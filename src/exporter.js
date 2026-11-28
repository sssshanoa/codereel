import { computeTimeline, renderFrame } from "./renderer.js";
import { WebmMuxer } from "./webm-muxer.js";

/**
 * Render and download a static PNG snapshot of the current frame.
 */
export function exportPngSnapshot(state, timeSec) {
  renderPngBlob(state, timeSec).then((blob) => {
    if (!blob) return;
    triggerDownload(blob, `codereel-snapshot-${Date.now()}.png`);
  });
}

/**
 * Render current frame as PNG Blob.
 * @returns {Promise<Blob|null>}
 */
export function renderPngBlob(state, timeSec) {
  const offscreen = document.createElement("canvas");
  const { width, height } = getExportDimensions(state.aspect, state.exportQuality, state.isPro);
  offscreen.width = width;
  offscreen.height = height;

  const ctx = offscreen.getContext("2d");
  const timeline = computeTimeline(state.scenes, state.typingSpeed, state.transitionStyle);
  renderFrame(ctx, width, height, state, timeline, timeSec);

  return new Promise((resolve) => {
    offscreen.toBlob((blob) => resolve(blob), "image/png");
  });
}

/**
 * Export the full multi-scene animation as a deterministic frame-accurate WebM video.
 * Prefers WebCodecs VideoEncoder + WebmMuxer (exact frame timestamps, zero drift),
 * and falls back cleanly to frame-stepped MediaRecorder captureStream(0).
 */
export async function exportWebmVideo(state, onProgress, signal) {
  const { width, height } = getExportDimensions(state.aspect, state.exportQuality, state.isPro);
  const fps = state.isPro && state.exportQuality !== "720p" ? 60 : 30;
  const bitrate = width >= 2160 ? 14_000_000 : width >= 1920 ? 8_000_000 : 4_500_000;

  const offscreen = document.createElement("canvas");
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext("2d", { alpha: false });

  const timeline = computeTimeline(state.scenes, state.typingSpeed, state.transitionStyle);
  const totalSec = timeline.totalDuration;
  const totalFrames = Math.max(1, Math.round(totalSec * fps));

  const webcodecsConfig = await findSupportedEncoderConfig(width, height, fps, bitrate);
  if (webcodecsConfig) {
    return exportWithWebCodecs({
      offscreen,
      ctx,
      width,
      height,
      fps,
      totalSec,
      totalFrames,
      state,
      timeline,
      encoderConfig: webcodecsConfig,
      onProgress,
      signal
    });
  }

  return exportWithMediaRecorder({
    offscreen,
    ctx,
    width,
    height,
    fps,
    bitrate,
    totalSec,
    totalFrames,
    state,
    timeline,
    onProgress,
    signal
  });
}

async function findSupportedEncoderConfig(width, height, fps, bitrate) {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") {
    return null;
  }
  const candidates = [
    { codec: "vp09.00.51.08", muxerCodec: "V_VP9" },
    { codec: "vp09.00.41.08", muxerCodec: "V_VP9" },
    { codec: "vp09.00.31.08", muxerCodec: "V_VP9" },
    { codec: "vp8", muxerCodec: "V_VP8" }
  ];
  for (const item of candidates) {
    try {
      const config = {
        codec: item.codec,
        width,
        height,
        bitrate,
        framerate: fps
      };
      const support = await VideoEncoder.isConfigSupported(config);
      if (support.supported) {
        return { ...config, muxerCodec: item.muxerCodec };
      }
    } catch {
      // Ignore unsupported candidate
    }
  }
  return null;
}

async function exportWithWebCodecs({
  offscreen,
  ctx,
  width,
  height,
  fps,
  totalSec,
  totalFrames,
  state,
  timeline,
  encoderConfig,
  onProgress,
  signal
}) {
  const muxer = new WebmMuxer({
    width,
    height,
    fps,
    codec: encoderConfig.muxerCodec
  });

  let encodeError = null;
  const encoder = new VideoEncoder({
    output: (chunk) => muxer.addVideoChunk(chunk),
    error: (err) => {
      encodeError = err || new Error("VideoEncoder error.");
    }
  });

  encoder.configure({
    codec: encoderConfig.codec,
    width,
    height,
    bitrate: encoderConfig.bitrate,
    framerate: fps
  });

  const frameDurationUs = Math.round(1_000_000 / fps);
  const keyInterval = Math.max(1, fps * 2);

  try {
    for (let i = 0; i < totalFrames; i++) {
      if (signal?.aborted) {
        throw new DOMException("Export cancelled by user.", "AbortError");
      }
      if (encodeError) throw encodeError;

      const t = Math.min(totalSec, i / fps);
      renderFrame(ctx, width, height, state, timeline, t);

      if (encoder.encodeQueueSize >= 8) {
        await waitForEncoderDrain(encoder);
      }
      if (encodeError) throw encodeError;

      const timestampUs = Math.round((i * 1_000_000) / fps);
      const vf = new VideoFrame(offscreen, {
        timestamp: timestampUs,
        duration: frameDurationUs
      });
      encoder.encode(vf, { keyFrame: i % keyInterval === 0 });
      vf.close();

      if (onProgress) {
        onProgress({
          pct: (i + 1) / totalFrames,
          timeSec: t,
          totalSec,
          frame: i + 1,
          totalFrames,
          fps,
          engine: "WebCodecs Frame-Exact"
        });
      }

      // Yield regularly so UI & Cancel remain responsive
      if (i % 2 === 1 || width >= 1920) {
        await yieldUiTick();
      }
    }

    if (signal?.aborted) {
      throw new DOMException("Export cancelled by user.", "AbortError");
    }

    await encoder.flush();
    if (encodeError) throw encodeError;
  } finally {
    if (encoder.state !== "closed") {
      try {
        encoder.close();
      } catch {
        // Ignore close error
      }
    }
  }

  const bytes = muxer.finalize();
  const blob = new Blob([bytes], { type: "video/webm" });
  const filename = `codereel-${width}x${height}-${fps}fps-${Date.now()}.webm`;
  triggerDownload(blob, filename);

  return {
    blob,
    filename,
    engine: "WebCodecs Frame-Exact",
    codec: encoderConfig.codec,
    width,
    height,
    fps,
    frameCount: totalFrames,
    durationSec: totalSec
  };
}

async function exportWithMediaRecorder({
  offscreen,
  ctx,
  width,
  height,
  fps,
  bitrate,
  totalSec,
  totalFrames,
  state,
  timeline,
  onProgress,
  signal
}) {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("Neither WebCodecs nor MediaRecorder is supported in this browser.");
  }

  const mimeType = pickSupportedMimeType();
  const stream = offscreen.captureStream(0);
  const track = stream.getVideoTracks()[0];
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: bitrate
  });

  const chunks = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  let aborted = false;
  const donePromise = new Promise((resolve, reject) => {
    recorder.onstop = () => {
      if (aborted) {
        reject(new DOMException("Export cancelled by user.", "AbortError"));
        return;
      }
      const blob = new Blob(chunks, { type: mimeType });
      const filename = `codereel-${width}x${height}-${fps}fps-${Date.now()}.webm`;
      triggerDownload(blob, filename);
      resolve({
        blob,
        filename,
        engine: "MediaRecorder Frame-Stepped",
        codec: mimeType,
        width,
        height,
        fps,
        frameCount: totalFrames,
        durationSec: totalSec
      });
    };
    recorder.onerror = (err) => reject(err.error || new Error("Video recording failed."));
  });

  recorder.start();
  const frameMs = 1000 / fps;
  const startWall = performance.now();

  for (let i = 0; i < totalFrames; i++) {
    if (signal?.aborted) {
      aborted = true;
      recorder.stop();
      return donePromise;
    }

    const t = Math.min(totalSec, i / fps);
    renderFrame(ctx, width, height, state, timeline, t);
    if (track && typeof track.requestFrame === "function") {
      track.requestFrame();
    }

    if (onProgress) {
      onProgress({
        pct: (i + 1) / totalFrames,
        timeSec: t,
        totalSec,
        frame: i + 1,
        totalFrames,
        fps,
        engine: "MediaRecorder Frame-Stepped"
      });
    }

    const nextTargetWall = startWall + (i + 1) * frameMs;
    const waitMs = nextTargetWall - performance.now();
    if (waitMs > 1) {
      await new Promise((r) => setTimeout(r, waitMs));
    } else {
      await yieldUiTick();
    }
  }

  await new Promise((r) => setTimeout(r, Math.max(80, frameMs * 2)));
  recorder.stop();
  return donePromise;
}

function waitForEncoderDrain(encoder) {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const prevHandler = encoder.ondequeue;
    encoder.ondequeue = () => {
      if (prevHandler) prevHandler();
      if (encoder.encodeQueueSize < 6) done();
    };
    setTimeout(done, 120);
  });
}

function yieldUiTick() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export function getExportDimensions(aspect, quality, isPro) {
  const effectiveQuality = isPro ? quality : "720p";
  const mult = effectiveQuality === "2160p" ? 3 : effectiveQuality === "1080p" ? 1.5 : 1;
  return {
    width: Math.round(aspect.width * mult),
    height: Math.round(aspect.height * mult)
  };
}

function pickSupportedMimeType() {
  const candidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm"
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return "video/webm";
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
