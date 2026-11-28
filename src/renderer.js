import { tokenizeDocument, sliceTokens, LANGUAGE_LABELS } from "./highlighter.js";

const docCache = new Map();

function getTokenizedLines(code, lang, palette, themeId) {
  const key = `${themeId}::${lang}::${code}`;
  let cached = docCache.get(key);
  if (!cached) {
    if (docCache.size > 60) {
      const firstKey = docCache.keys().next().value;
      docCache.delete(firstKey);
    }
    cached = tokenizeDocument(code, lang, palette);
    docCache.set(key, cached);
  }
  return cached;
}

/**
 * Parse focus spec like "0", "4", "4-7", or "2,5" into a Set of 1-based line numbers.
 * @param {string|number} spec
 * @returns {Set<number>}
 */
export function parseFocusLines(spec) {
  const set = new Set();
  if (spec === null || spec === undefined) return set;
  const raw = String(spec).trim();
  if (!raw || raw === "0") return set;

  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const range = trimmed.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const a = Math.max(1, Number(range[1]));
      const b = Math.min(500, Number(range[2]));
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      for (let n = lo; n <= hi; n++) set.add(n);
    } else {
      const n = Number(trimmed);
      if (Number.isFinite(n) && n >= 1) set.add(Math.floor(n));
    }
  }
  return set;
}

/**
 * Compute deterministic multi-scene timeline with Smart Terminal & line easing timings.
 */
export function computeTimeline(scenes, typingSpeed, transitionStyle = "crossfade") {
  const entries = [];
  let cursor = 0;
  const speed = Math.max(10, Number(typingSpeed) || 42);

  scenes.forEach((scene, index) => {
    const text = scene.code || "";
    const lines = text.split("\n");
    const mode = scene.mode || "typewriter";
    const hold = Math.max(0.5, Number(scene.duration) || 2.0);
    const transDelay = index > 0 && transitionStyle !== "cut" ? 0.16 : 0;

    let animDuration = 0;
    let lineTimings = null;

    if (mode === "terminal") {
      // Smart shell mode: type prompt commands realistically, then stream stdout cleanly
      const parsed = tokenizeDocument(text, scene.lang || "bash", {
        text: "#fff",
        muted: "#aaa",
        comment: "#777",
        keyword: "#fff",
        fn: "#fff",
        string: "#fff",
        number: "#fff",
        punct: "#fff",
        diffAdd: "#fff",
        diffDel: "#fff"
      });
      let t = 0;
      const nonCmdCount = parsed.filter((l) => l.kind !== "command" && l.raw.trim()).length;
      const outputStep = nonCmdCount > 10 ? 0.065 : 0.095;

      lineTimings = parsed.map((lineInfo) => {
        const start = t;
        if (!lineInfo.raw.trim()) {
          t += 0.05;
          return { kind: "output", start, end: t, promptLen: 0, len: lineInfo.raw.length };
        }
        if (lineInfo.kind === "command") {
          const cmdLen = Math.max(1, lineInfo.raw.length - lineInfo.promptLen);
          const typeTime = Math.max(0.22, cmdLen / speed);
          const enterPause = 0.18;
          t += typeTime + enterPause;
          return {
            kind: "command",
            start,
            typeEnd: start + typeTime,
            end: t,
            promptLen: lineInfo.promptLen,
            len: lineInfo.raw.length
          };
        }
        const revealDur = 0.12;
        t += outputStep;
        return {
          kind: "output",
          start,
          end: start + revealDur,
          promptLen: 0,
          len: lineInfo.raw.length
        };
      });
      animDuration = Math.max(0.5, t);
    } else if (mode === "typewriter") {
      animDuration = Math.max(0.55, text.length / speed);
    } else if (mode === "line") {
      const step = lines.length > 10 ? 0.17 : 0.23;
      const fadeDur = 0.2;
      lineTimings = lines.map((raw, idx) => ({
        kind: "line",
        start: idx * step,
        end: idx * step + fadeDur,
        len: raw.length
      }));
      animDuration = Math.max(0.45, (lines.length - 1) * step + fadeDur);
    } else {
      animDuration = 0;
    }

    const total = transDelay + animDuration + hold;
    const transDur = index > 0 && transitionStyle !== "cut" ? Math.min(0.34, total * 0.26) : 0;

    entries.push({
      index,
      scene,
      mode,
      start: cursor,
      transDelay,
      transDur,
      animStart: cursor + transDelay,
      animEnd: cursor + transDelay + animDuration,
      end: cursor + total,
      animDuration,
      hold,
      total,
      lineTimings
    });
    cursor += total;
  });

  return { entries, totalDuration: Math.max(0.5, cursor) };
}

/**
 * Sample timeline at timestamp `timeSec`.
 */
export function sampleTimeline(timeline, timeSec) {
  const { entries, totalDuration } = timeline;
  if (!entries.length) return null;

  const clamped = Math.max(0, Math.min(timeSec, totalDuration));
  let activeIndex = entries.length - 1;
  for (let i = 0; i < entries.length; i++) {
    if (clamped <= entries[i].end) {
      activeIndex = i;
      break;
    }
  }

  const entry = entries[activeIndex];
  const prevEntry = activeIndex > 0 ? entries[activeIndex - 1] : null;
  const localT = Math.max(0, clamped - entry.start);
  const animLocalT = Math.max(0, localT - entry.transDelay);
  const progress = entry.animDuration > 0 ? Math.min(1, animLocalT / entry.animDuration) : 1;

  return { entry, prevEntry, activeIndex, localT, animLocalT, progress };
}

/**
 * Compute per-line visibility state for an entry at `animLocalT`.
 */
function resolveRevealState(entry, lines, animLocalT) {
  const mode = entry.mode;
  const fullText = entry.scene.code || "";

  if (mode === "instant") {
    return {
      visibleChars: fullText.length,
      cursorLine: lines.length - 1,
      cursorCol: lines[lines.length - 1]?.raw.length || 0,
      isTyping: false,
      activeLineFloat: lines.length - 1,
      lineStates: lines.map((l) => ({ chars: l.raw.length, alpha: 1, yOffset: 0, newCharBoost: 0 }))
    };
  }

  if (mode === "typewriter") {
    const progress = entry.animDuration > 0 ? Math.min(1, animLocalT / entry.animDuration) : 1;
    const exactChars = fullText.length * progress;
    const visibleChars = Math.floor(exactChars);
    let remaining = visibleChars;
    let cursorLine = 0;
    let cursorCol = 0;
    const lineStates = [];

    for (let i = 0; i < lines.length; i++) {
      const len = lines[i].raw.length;
      if (remaining >= len) {
        lineStates.push({ chars: len, alpha: 1, yOffset: 0, newCharBoost: 0 });
        remaining -= len + 1; // +1 for newline
        if (remaining >= 0 && i < lines.length - 1) {
          cursorLine = i + 1;
          cursorCol = 0;
        } else {
          cursorLine = i;
          cursorCol = len;
        }
      } else if (remaining > 0) {
        lineStates.push({
          chars: remaining,
          alpha: 1,
          yOffset: 0,
          newCharBoost: 1 - (exactChars - visibleChars)
        });
        cursorLine = i;
        cursorCol = remaining;
        remaining = -1;
      } else if (remaining === 0 && i === cursorLine) {
        lineStates.push({ chars: 0, alpha: 1, yOffset: 0, newCharBoost: 0 });
        remaining = -1;
      } else {
        lineStates.push({ chars: 0, alpha: 0, yOffset: 0, newCharBoost: 0 });
      }
    }

    return {
      visibleChars,
      cursorLine,
      cursorCol,
      isTyping: progress < 1,
      activeLineFloat: cursorLine,
      lineStates
    };
  }

  if (mode === "terminal" && entry.lineTimings) {
    let visibleChars = 0;
    let cursorLine = 0;
    let cursorCol = 0;
    let isTyping = false;
    let activeLineFloat = 0;
    const lineStates = [];

    for (let i = 0; i < lines.length; i++) {
      const lt = entry.lineTimings[i];
      const rawLen = lines[i].raw.length;
      if (!lt || animLocalT < lt.start) {
        lineStates.push({ chars: 0, alpha: 0, yOffset: 0, newCharBoost: 0 });
        continue;
      }

      if (lt.kind === "command") {
        const typeDur = Math.max(0.01, lt.typeEnd - lt.start);
        const typeProgress = Math.min(1, (animLocalT - lt.start) / typeDur);
        const cmdChars = Math.max(0, rawLen - lt.promptLen);
        const chars = Math.min(rawLen, lt.promptLen + Math.floor(cmdChars * typeProgress));
        visibleChars += chars;
        cursorLine = i;
        cursorCol = chars;
        activeLineFloat = i;
        if (animLocalT < lt.end) isTyping = true;
        lineStates.push({
          chars,
          alpha: 1,
          yOffset: 0,
          newCharBoost: typeProgress < 1 ? 1 : 0
        });
      } else {
        const dur = Math.max(0.01, lt.end - lt.start);
        const p = Math.min(1, (animLocalT - lt.start) / dur);
        const eased = easeOutCubic(p);
        visibleChars += rawLen;
        cursorLine = i;
        cursorCol = rawLen;
        activeLineFloat = i + eased * 0.2;
        lineStates.push({
          chars: rawLen,
          alpha: eased,
          yOffset: (1 - eased) * 6,
          newCharBoost: 0
        });
      }
    }

    return {
      visibleChars,
      cursorLine,
      cursorCol,
      isTyping: isTyping || animLocalT < entry.animDuration,
      activeLineFloat,
      lineStates
    };
  }

  // "line" mode with smooth fade & upward micro-slide
  const timings = entry.lineTimings || [];
  let visibleChars = 0;
  let cursorLine = 0;
  let cursorCol = 0;
  let activeLineFloat = 0;
  const lineStates = [];

  for (let i = 0; i < lines.length; i++) {
    const lt = timings[i];
    const rawLen = lines[i].raw.length;
    if (!lt || animLocalT < lt.start) {
      lineStates.push({ chars: 0, alpha: 0, yOffset: 0, newCharBoost: 0 });
      continue;
    }
    const dur = Math.max(0.01, lt.end - lt.start);
    const p = Math.min(1, (animLocalT - lt.start) / dur);
    const eased = easeOutCubic(p);
    visibleChars += rawLen;
    cursorLine = i;
    cursorCol = rawLen;
    activeLineFloat = i + eased * 0.15;
    lineStates.push({
      chars: rawLen,
      alpha: eased,
      yOffset: (1 - eased) * 7,
      newCharBoost: 0
    });
  }

  return {
    visibleChars,
    cursorLine,
    cursorCol,
    isTyping: animLocalT < entry.animDuration,
    activeLineFloat,
    lineStates
  };
}

/**
 * Draw one complete studio frame onto a 2D canvas context.
 */
export function renderFrame(ctx, width, height, state, timeline, timeSec) {
  const sample = sampleTimeline(timeline, timeSec);
  if (!sample) return { visibleChars: 0, activeSceneIndex: 0, totalScenes: 0 };

  const { entry, prevEntry, activeIndex, localT, animLocalT } = sample;
  const totalScenes = timeline.entries.length;
  const scaleFactor = width / 1280;

  // 1. Steady backdrop + optional dot grid
  drawBackdrop(ctx, width, height, state.backdrop, timeSec, state.zoomEnabled, state.showGrid, scaleFactor);

  // 2. Scene transition handling
  const transitionStyle = state.transitionStyle || "crossfade";
  const inTransition = prevEntry && entry.transDur > 0 && localT < entry.transDur;

  let visibleChars = 0;

  if (inTransition && transitionStyle === "crossfade") {
    const tp = easeInOutCubic(localT / entry.transDur);
    visibleChars = renderPersistentCrossfade(
      ctx,
      width,
      height,
      state,
      prevEntry,
      entry,
      totalScenes,
      animLocalT,
      timeSec,
      tp
    );
  } else if (inTransition && (transitionStyle === "slide" || transitionStyle === "fade")) {
    const tp = easeInOutCubic(localT / entry.transDur);
    const isSlide = transitionStyle === "slide";
    const slideDist = width * 0.11;

    // Outgoing scene
    renderWindowScene(ctx, width, height, state, prevEntry, totalScenes, prevEntry.total, timeSec, {
      alpha: 1 - tp,
      offsetX: isSlide ? -slideDist * tp : 0,
      scale: isSlide ? 1 - 0.02 * tp : 1 - 0.035 * tp
    });

    // Incoming scene
    visibleChars = renderWindowScene(ctx, width, height, state, entry, totalScenes, animLocalT, timeSec, {
      alpha: tp,
      offsetX: isSlide ? slideDist * (1 - tp) : 0,
      scale: isSlide ? 0.98 + 0.02 * tp : 1.03 - 0.03 * tp
    });
  } else {
    visibleChars = renderWindowScene(ctx, width, height, state, entry, totalScenes, animLocalT, timeSec, {
      alpha: 1,
      offsetX: 0,
      scale: 1
    });
  }

  // 3. Optional Free Edition corner badge
  if (state.showWatermark) {
    drawWatermark(ctx, width, height, scaleFactor);
  }

  return { visibleChars, activeSceneIndex: activeIndex, totalScenes };
}

function getWindowGeometry(width, height, padding) {
  const scaleFactor = width / 1280;
  const pad = padding * scaleFactor;
  const winX = pad;
  const winY = pad * 0.82;
  const winW = width - pad * 2;
  const winH = height - pad * 1.64;
  return { scaleFactor, winX, winY, winW, winH, headerH: 46 * scaleFactor };
}

function renderPersistentCrossfade(ctx, width, height, state, prevEntry, nextEntry, totalScenes, nextAnimLocalT, timeSec, tp) {
  const theme = state.theme;
  const { scaleFactor, winX, winY, winW, winH, headerH } = getWindowGeometry(width, height, state.padding);
  const cornerRadius = 16 * scaleFactor;

  ctx.save();
  applyCameraBreath(ctx, width, height, state.zoomEnabled, timeSec, 1);
  drawWindowShell(ctx, winX, winY, winW, winH, cornerRadius, headerH, scaleFactor, theme);

  // Crossfade header content
  ctx.save();
  ctx.globalAlpha = 1 - tp;
  drawWindowChrome(ctx, winX, winY, winW, headerH, scaleFactor, state, prevEntry, totalScenes);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = tp;
  drawWindowChrome(ctx, winX, winY, winW, headerH, scaleFactor, state, nextEntry, totalScenes);
  ctx.restore();

  // Clip code viewport to rounded window AND below header bar
  ctx.save();
  roundRectPath(ctx, winX, winY, winW, winH, cornerRadius);
  ctx.clip();
  ctx.beginPath();
  ctx.rect(winX, winY + headerH, winW, winH - headerH);
  ctx.clip();

  ctx.save();
  ctx.globalAlpha = 1 - tp;
  drawCodeContent(ctx, winX, winY, winW, winH, headerH, scaleFactor, state, prevEntry, prevEntry.animDuration + prevEntry.hold, timeSec);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = tp;
  const chars = drawCodeContent(ctx, winX, winY, winW, winH, headerH, scaleFactor, state, nextEntry, nextAnimLocalT, timeSec);
  ctx.restore();

  ctx.restore();
  drawWindowBorder(ctx, winX, winY, winW, winH, cornerRadius, scaleFactor, theme);
  ctx.restore();
  return chars;
}

function renderWindowScene(ctx, width, height, state, entry, totalScenes, animLocalT, timeSec, transform) {
  const theme = state.theme;
  const { scaleFactor, winX, winY, winW, winH, headerH } = getWindowGeometry(width, height, state.padding);
  const cornerRadius = 16 * scaleFactor;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, transform.alpha));
  if (transform.offsetX) ctx.translate(transform.offsetX, 0);

  const enterEase = entry.index === 0 ? easeOutCubic(Math.min(1, animLocalT / 0.35)) : 1;
  const entryScale = state.zoomEnabled ? (0.975 + 0.025 * enterEase) : 1;
  applyCameraBreath(ctx, width, height, state.zoomEnabled, timeSec, entryScale * (transform.scale || 1));

  drawWindowShell(ctx, winX, winY, winW, winH, cornerRadius, headerH, scaleFactor, theme);

  ctx.save();
  roundRectPath(ctx, winX, winY, winW, winH, cornerRadius);
  ctx.clip();

  drawWindowChrome(ctx, winX, winY, winW, headerH, scaleFactor, state, entry, totalScenes);
  const visibleChars = drawCodeContent(
    ctx,
    winX,
    winY,
    winW,
    winH,
    headerH,
    scaleFactor,
    state,
    entry,
    animLocalT,
    timeSec
  );

  ctx.restore();
  drawWindowBorder(ctx, winX, winY, winW, winH, cornerRadius, scaleFactor, theme);
  ctx.restore();
  return visibleChars;
}

function applyCameraBreath(ctx, width, height, zoomEnabled, timeSec, baseScale) {
  const breath = zoomEnabled ? 1 + Math.sin(timeSec * 0.85) * 0.006 : 1;
  const scale = baseScale * breath;
  if (scale !== 1) {
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, scale);
    ctx.translate(-width / 2, -height / 2);
  }
}

function drawWindowShell(ctx, winX, winY, winW, winH, cornerRadius, headerH, scaleFactor, theme) {
  // Multi-layer depth shadow
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.58)";
  ctx.shadowBlur = 48 * scaleFactor;
  ctx.shadowOffsetY = 24 * scaleFactor;
  roundRectPath(ctx, winX, winY, winW, winH, cornerRadius);
  ctx.fillStyle = theme.bg;
  ctx.fill();
  ctx.restore();

  // Header bar fill inside clip
  ctx.save();
  roundRectPath(ctx, winX, winY, winW, winH, cornerRadius);
  ctx.clip();
  ctx.fillStyle = theme.header;
  ctx.fillRect(winX, winY, winW, headerH);

  ctx.strokeStyle = theme.border;
  ctx.lineWidth = Math.max(1, scaleFactor);
  ctx.beginPath();
  ctx.moveTo(winX, winY + headerH);
  ctx.lineTo(winX + winW, winY + headerH);
  ctx.stroke();
  ctx.restore();
}

function drawWindowBorder(ctx, winX, winY, winW, winH, cornerRadius, scaleFactor, theme) {
  roundRectPath(ctx, winX, winY, winW, winH, cornerRadius);
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.25 * scaleFactor;
  ctx.stroke();

  // Subtle top glass edge highlight
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(winX + cornerRadius, winY + 1 * scaleFactor);
  ctx.lineTo(winX + winW - cornerRadius, winY + 1 * scaleFactor);
  ctx.strokeStyle = theme.light ? "rgba(255, 255, 255, 0.7)" : "rgba(255, 255, 255, 0.1)";
  ctx.lineWidth = 1 * scaleFactor;
  ctx.stroke();
  ctx.restore();
}

function drawCodeContent(ctx, winX, winY, winW, winH, headerH, scaleFactor, state, entry, animLocalT, timeSec) {
  const { scene } = entry;
  const theme = state.theme;
  const lines = getTokenizedLines(scene.code || "", scene.lang || "javascript", theme.palette, theme.id);
  const reveal = resolveRevealState(entry, lines, animLocalT);

  const fontSize = state.fontSize * scaleFactor;
  const lineHeight = fontSize * 1.64;
  const codeLeft = winX + 26 * scaleFactor;
  const codeTop = winY + headerH + 22 * scaleFactor;
  const viewportH = winH - headerH - 36 * scaleFactor;
  const maxLinesVisible = Math.max(1, Math.floor(viewportH / lineHeight));

  // Smooth continuous auto-scroll following active line
  const maxScroll = Math.max(0, lines.length - maxLinesVisible);
  const targetScroll = Math.min(maxScroll, Math.max(0, reveal.activeLineFloat - (maxLinesVisible - 1.5)));
  const firstVisible = Math.max(0, Math.floor(targetScroll));
  const subPixelY = (targetScroll - firstVisible) * lineHeight;

  const focusSet = parseFocusLines(scene.focusLine);
  let spotlightStrength = 0;
  if (focusSet.size > 0) {
    if (entry.mode === "instant") {
      spotlightStrength = 1;
    } else if (animLocalT >= entry.animDuration * 0.85) {
      spotlightStrength = easeOutCubic(Math.min(1, (animLocalT - entry.animDuration * 0.85) / 0.35));
    }
  }

  const gutterW = state.showLineNumbers ? (lines.length >= 100 ? 52 : 42) * scaleFactor : 0;
  const baseFont = `500 ${fontSize}px "JetBrains Mono", "Fira Code", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  const boldFont = `700 ${fontSize}px "JetBrains Mono", "Fira Code", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  ctx.textBaseline = "top";

  const endLineIdx = Math.min(lines.length, firstVisible + maxLinesVisible + 2);

  ctx.save();
  ctx.beginPath();
  ctx.rect(winX, winY + headerH + 4 * scaleFactor, winW, winH - headerH - 8 * scaleFactor);
  ctx.clip();

  for (let idx = firstVisible; idx < endLineIdx; idx++) {
    const ls = reveal.lineStates[idx];
    if (!ls || ls.alpha <= 0.01) continue;

    const lineInfo = lines[idx];
    const visualRow = idx - firstVisible;
    const y = codeTop + visualRow * lineHeight - subPixelY + ls.yOffset * scaleFactor;
    if (y + lineHeight < winY + headerH || y > winY + winH) continue;

    const lineNum = idx + 1;
    const isFocused = focusSet.has(lineNum);
    const isDimmed = focusSet.size > 0 && !isFocused;
    const dimAlpha = isDimmed ? 1 - 0.65 * spotlightStrength : 1;

    // Row highlight backgrounds (Diff / Active typing line / Spotlight)
    if (scene.lang === "diff") {
      if (lineInfo.kind === "diff-add") {
        ctx.fillStyle = "rgba(74, 222, 128, 0.11)";
        ctx.fillRect(winX, y - 3 * scaleFactor, winW, lineHeight);
        ctx.fillStyle = theme.palette.diffAdd || "#4ade80";
        ctx.fillRect(winX, y - 3 * scaleFactor, 3.5 * scaleFactor, lineHeight);
      } else if (lineInfo.kind === "diff-del") {
        ctx.fillStyle = "rgba(248, 113, 113, 0.11)";
        ctx.fillRect(winX, y - 3 * scaleFactor, winW, lineHeight);
        ctx.fillStyle = theme.palette.diffDel || "#f87171";
        ctx.fillRect(winX, y - 3 * scaleFactor, 3.5 * scaleFactor, lineHeight);
      }
    } else if (isFocused && spotlightStrength > 0) {
      ctx.fillStyle = `rgba(99, 102, 241, ${0.18 * spotlightStrength})`;
      ctx.fillRect(winX, y - 3 * scaleFactor, winW, lineHeight);
      ctx.fillStyle = `rgba(129, 140, 248, ${0.9 * spotlightStrength})`;
      ctx.fillRect(winX, y - 3 * scaleFactor, 3 * scaleFactor, lineHeight);
    } else if (reveal.isTyping && idx === reveal.cursorLine) {
      ctx.fillStyle = theme.light ? "rgba(15, 23, 42, 0.04)" : "rgba(255, 255, 255, 0.035)";
      ctx.fillRect(winX, y - 3 * scaleFactor, winW, lineHeight);
    }

    ctx.save();
    ctx.globalAlpha *= ls.alpha * dimAlpha;

    if (state.showLineNumbers) {
      ctx.font = baseFont;
      ctx.fillStyle = isFocused && spotlightStrength > 0.3 ? theme.dot : theme.palette.comment;
      ctx.fillText(String(lineNum).padStart(2, " "), codeLeft, y);
    }

    let x = codeLeft + gutterW;
    const shownTokens = sliceTokens(lineInfo.tokens, ls.chars);
    for (const tok of shownTokens) {
      ctx.font = tok.bold ? boldFont : baseFont;
      ctx.fillStyle = tok.color;
      ctx.fillText(tok.text, x, y);
      x += ctx.measureText(tok.text).width;
    }

    // Cursor drawing on active line
    const showCursor =
      state.cursorStyle !== "none" &&
      idx === reveal.cursorLine &&
      (reveal.isTyping || Math.floor(timeSec * 2) % 2 === 0);

    if (showCursor) {
      drawCursor(ctx, x, y, fontSize, scaleFactor, theme.dot, state.cursorStyle || "bar");
    }

    ctx.restore();
  }

  ctx.restore();
  return reveal.visibleChars;
}

function drawCursor(ctx, x, y, fontSize, scaleFactor, color, style) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8 * scaleFactor;
  if (style === "block") {
    ctx.globalAlpha *= 0.72;
    ctx.fillRect(x + 2 * scaleFactor, y + 1 * scaleFactor, fontSize * 0.58, fontSize * 1.15);
  } else if (style === "underline") {
    ctx.fillRect(x + 2 * scaleFactor, y + fontSize * 1.05, fontSize * 0.58, 2.5 * scaleFactor);
  } else {
    ctx.fillRect(x + 2 * scaleFactor, y + 1 * scaleFactor, 2.5 * scaleFactor, fontSize * 1.15);
  }
  ctx.restore();
}

function drawBackdrop(ctx, width, height, backdrop, timeSec, animate, showGrid, scaleFactor) {
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, backdrop.colors[0]);
  grad.addColorStop(0.52, backdrop.colors[1]);
  grad.addColorStop(1, backdrop.colors[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Dual ambient glow orbs
  const shiftX = animate ? Math.sin(timeSec * 0.55) * width * 0.06 : 0;
  const shiftY = animate ? Math.cos(timeSec * 0.45) * height * 0.04 : 0;
  const orb1 = ctx.createRadialGradient(
    width * 0.22 + shiftX,
    height * 0.24 + shiftY,
    10,
    width * 0.22 + shiftX,
    height * 0.24 + shiftY,
    width * 0.62
  );
  orb1.addColorStop(0, "rgba(255, 255, 255, 0.14)");
  orb1.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, width, height);

  const orb2 = ctx.createRadialGradient(
    width * 0.82 - shiftX,
    height * 0.78 - shiftY,
    10,
    width * 0.82 - shiftX,
    height * 0.78 - shiftY,
    width * 0.5
  );
  orb2.addColorStop(0, "rgba(255, 255, 255, 0.08)");
  orb2.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, width, height);

  if (showGrid) {
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.055)";
    const step = 32 * scaleFactor;
    const radius = 1.15 * scaleFactor;
    for (let gx = step * 0.5; gx < width; gx += step) {
      for (let gy = step * 0.5; gy < height; gy += step) {
        ctx.beginPath();
        ctx.arc(gx, gy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function drawWindowChrome(ctx, winX, winY, winW, headerH, scaleFactor, state, entry, totalScenes) {
  const { scene, index } = entry;
  const theme = state.theme;
  const centerY = winY + headerH / 2;

  if (state.windowStyle === "macos") {
    const dots = ["#ff5f56", "#ffbd2e", "#27c93f"];
    dots.forEach((color, idx) => {
      ctx.beginPath();
      ctx.arc(winX + (22 + idx * 20) * scaleFactor, centerY, 6 * scaleFactor, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });
  } else if (state.windowStyle === "retro") {
    ctx.font = `700 ${11 * scaleFactor}px ui-monospace, monospace`;
    ctx.fillStyle = theme.dot;
    ctx.textBaseline = "middle";
    ctx.fillText("[ REC ● ]", winX + 18 * scaleFactor, centerY);
  }

  ctx.font = `600 ${13 * scaleFactor}px Inter, -apple-system, sans-serif`;
  ctx.fillStyle = theme.palette.muted;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText(scene.title || "untitled", winX + winW / 2, centerY);
  ctx.textAlign = "left";

  if (state.showLangBadge !== false) {
    const langLabel = LANGUAGE_LABELS[scene.lang] || (scene.lang || "CODE").toUpperCase();
    const badgeText = totalScenes > 1 ? `${langLabel} · ${index + 1}/${totalScenes}` : langLabel;
    ctx.save();
    ctx.font = `600 ${10.5 * scaleFactor}px ui-monospace, SFMono-Regular, monospace`;
    const textW = ctx.measureText(badgeText).width;
    const bw = textW + 16 * scaleFactor;
    const bh = 22 * scaleFactor;
    const bx = winX + winW - bw - 14 * scaleFactor;
    const by = centerY - bh / 2;

    roundRectPath(ctx, bx, by, bw, bh, 6 * scaleFactor);
    ctx.fillStyle = theme.light ? "rgba(15, 23, 42, 0.06)" : "rgba(255, 255, 255, 0.07)";
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = scaleFactor;
    ctx.stroke();

    ctx.fillStyle = theme.palette.muted;
    ctx.textBaseline = "middle";
    ctx.fillText(badgeText, bx + 8 * scaleFactor, centerY + 0.5 * scaleFactor);
    ctx.restore();
  }
}

function drawWatermark(ctx, width, height, scaleFactor) {
  const text = "Made with CodeReel";
  ctx.save();
  ctx.font = `600 ${12 * scaleFactor}px Inter, sans-serif`;
  const textW = ctx.measureText(text).width;
  const boxW = textW + 20 * scaleFactor;
  const boxH = 26 * scaleFactor;
  const x = width - boxW - 18 * scaleFactor;
  const y = height - boxH - 14 * scaleFactor;

  roundRectPath(ctx, x, y, boxW, boxH, 999);
  ctx.fillStyle = "rgba(9, 11, 16, 0.58)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  ctx.lineWidth = scaleFactor;
  ctx.stroke();

  ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 10 * scaleFactor, y + boxH / 2);
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
