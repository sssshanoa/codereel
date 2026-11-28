const textEncoder = new TextEncoder();

/**
 * Pure-JS WebM (EBML/Matroska) muxer for WebCodecs EncodedVideoChunk output.
 * Produces deterministic, seekable WebM with exact Duration, Cluster Timecodes, and Cues.
 */
export class WebmMuxer {
  /**
   * @param {{ width: number, height: number, fps: number, codec: "V_VP9"|"V_VP8" }} options
   */
  constructor({ width, height, fps, codec = "V_VP9" }) {
    this.width = width;
    this.height = height;
    this.fps = fps;
    this.codec = codec;
    this.clusters = [];
    this.currentCluster = null;
    this.maxTimestampMs = 0;
  }

  /**
   * Add an encoded video frame chunk.
   * @param {EncodedVideoChunk} chunk
   */
  addVideoChunk(chunk) {
    const data = new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    const timeMs = Math.max(0, Math.round(chunk.timestamp / 1000));
    const isKeyframe = chunk.type === "key";

    if (chunk.duration != null) {
      const endMs = Math.round((chunk.timestamp + chunk.duration) / 1000);
      if (endMs > this.maxTimestampMs) this.maxTimestampMs = endMs;
    } else if (timeMs > this.maxTimestampMs) {
      this.maxTimestampMs = timeMs + Math.round(1000 / this.fps);
    }

    const needNewCluster =
      !this.currentCluster ||
      timeMs < this.currentCluster.timeMs ||
      (isKeyframe && timeMs - this.currentCluster.timeMs >= 1000) ||
      timeMs - this.currentCluster.timeMs >= 30000;

    if (needNewCluster) {
      this.currentCluster = {
        timeMs,
        hasKeyframe: isKeyframe,
        blocks: []
      };
      this.clusters.push(this.currentCluster);
    } else if (isKeyframe) {
      this.currentCluster.hasKeyframe = true;
    }

    const relTimeMs = Math.max(-32768, Math.min(32767, timeMs - this.currentCluster.timeMs));
    this.currentCluster.blocks.push({
      relTimeMs,
      isKeyframe,
      data
    });
  }

  /**
   * Finalize WebM container bytes.
   * @returns {Uint8Array}
   */
  finalize() {
    const durationMs = Math.max(this.maxTimestampMs, Math.round(1000 / this.fps));
    const ebmlHeader = buildEbmlHeader();
    const infoEl = buildInfoElement(durationMs);
    const tracksEl = buildTracksElement(this.width, this.height, this.fps, this.codec);

    const clusterBuffers = [];
    const cueEntries = [];
    let segmentPayloadOffset = infoEl.length + tracksEl.length;

    for (const cluster of this.clusters) {
      const clusterBuf = buildClusterElement(cluster);
      if (cluster.hasKeyframe) {
        cueEntries.push({
          timeMs: cluster.timeMs,
          clusterOffset: segmentPayloadOffset
        });
      }
      segmentPayloadOffset += clusterBuf.length;
      clusterBuffers.push(clusterBuf);
    }

    const cuesEl = buildCuesElement(cueEntries);
    const segmentPayloadSize = segmentPayloadOffset + cuesEl.length;
    const segmentHeader = concatBytes([
      idBytes(0x18538067),
      encodeVintLength(segmentPayloadSize)
    ]);

    return concatBytes([
      ebmlHeader,
      segmentHeader,
      infoEl,
      tracksEl,
      ...clusterBuffers,
      cuesEl
    ]);
  }
}

function buildEbmlHeader() {
  return ebmlMaster(0x1a45dfa3, [
    ebmlUint(0x4286, 1),
    ebmlUint(0x42f7, 1),
    ebmlUint(0x42f2, 4),
    ebmlUint(0x42f3, 8),
    ebmlString(0x4282, "webm"),
    ebmlUint(0x4287, 2),
    ebmlUint(0x4285, 2)
  ]);
}

function buildInfoElement(durationMs) {
  return ebmlMaster(0x1549a966, [
    ebmlUint(0x2ad7b1, 1_000_000),
    ebmlString(0x4d80, "CodeReel-Muxer"),
    ebmlString(0x5741, "CodeReel"),
    ebmlFloat64(0x4489, durationMs)
  ]);
}

function buildTracksElement(width, height, fps, codec) {
  const defaultDurationNs = Math.round(1_000_000_000 / Math.max(1, fps));
  return ebmlMaster(0x1654ae6b, [
    ebmlMaster(0xae, [
      ebmlUint(0xd7, 1),
      ebmlUint(0x73c5, 1),
      ebmlUint(0x83, 1),
      ebmlUint(0x9c, 0),
      ebmlString(0x86, codec),
      ebmlUint(0x23e383, defaultDurationNs),
      ebmlMaster(0xe0, [
        ebmlUint(0xb0, width),
        ebmlUint(0xba, height)
      ])
    ])
  ]);
}

function buildClusterElement(cluster) {
  const children = [ebmlUint(0xe7, cluster.timeMs)];
  for (const block of cluster.blocks) {
    const header = new Uint8Array(4);
    header[0] = 0x81; // track 1 VINT
    const dv = new DataView(header.buffer);
    dv.setInt16(1, block.relTimeMs, false);
    header[3] = block.isKeyframe ? 0x80 : 0x00;

    const payloadLen = header.length + block.data.length;
    children.push(concatBytes([
      idBytes(0xa3),
      encodeVintLength(payloadLen),
      header,
      block.data
    ]));
  }
  return ebmlMaster(0x1f43b675, children);
}

function buildCuesElement(entries) {
  const cuePoints = entries.map((entry) =>
    ebmlMaster(0xbb, [
      ebmlUint(0xb3, entry.timeMs),
      ebmlMaster(0xb7, [
        ebmlUint(0xf7, 1),
        ebmlUint(0xf1, entry.clusterOffset)
      ])
    ])
  );
  return ebmlMaster(0x1c53bb6b, cuePoints);
}

function ebmlMaster(id, children) {
  const body = concatBytes(children);
  return concatBytes([idBytes(id), encodeVintLength(body.length), body]);
}

function ebmlString(id, str) {
  const bytes = textEncoder.encode(str);
  return concatBytes([idBytes(id), encodeVintLength(bytes.length), bytes]);
}

function ebmlUint(id, value) {
  let num = Math.max(0, Math.floor(value));
  const bytes = [];
  do {
    bytes.unshift(num % 256);
    num = Math.floor(num / 256);
  } while (num > 0);
  const body = new Uint8Array(bytes);
  return concatBytes([idBytes(id), encodeVintLength(body.length), body]);
}

function ebmlFloat64(id, value) {
  const buf = new Uint8Array(8);
  new DataView(buf.buffer).setFloat64(0, value, false);
  return concatBytes([idBytes(id), encodeVintLength(8), buf]);
}

function idBytes(id) {
  const bytes = [];
  let v = id;
  while (v > 0) {
    bytes.unshift(v & 0xff);
    v = Math.floor(v / 256);
  }
  return new Uint8Array(bytes);
}

function encodeVintLength(len) {
  let width = 1;
  while (width < 8) {
    const maxVal = Math.pow(2, 7 * width) - 2;
    if (len <= maxVal) break;
    width += 1;
  }
  const out = new Uint8Array(width);
  let remaining = BigInt(len);
  for (let i = width - 1; i >= 0; i--) {
    out[i] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }
  out[0] |= 1 << (8 - width);
  return out;
}

function concatBytes(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}
