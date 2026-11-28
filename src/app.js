import {
  PRO_PRICE_LABEL,
  CHECKOUT_URL,
  STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  LICENSE_KEY_STORAGE,
  verifyLicenseKey
} from "./config.js";
import {
  ASPECT_RATIOS,
  EDITOR_THEMES,
  BACKDROPS,
  CURSOR_STYLES,
  TRANSITION_STYLES
} from "./themes.js";
import { TEMPLATES } from "./templates.js";
import { computeTimeline, renderFrame } from "./renderer.js";
import {
  exportPngSnapshot,
  renderPngBlob,
  exportWebmVideo
} from "./exporter.js";
import { playKeyClick } from "./audio.js";

const DEFAULT_SCENES = TEMPLATES[0].scenes;

const state = {
  scenes: structuredClone(DEFAULT_SCENES),
  selectedSceneId: DEFAULT_SCENES[0].id,
  aspect: ASPECT_RATIOS[0],
  theme: EDITOR_THEMES[0],
  backdrop: BACKDROPS[0],
  windowStyle: "macos",
  fontSize: 18,
  padding: 72,
  showLineNumbers: true,
  showLangBadge: true,
  showGrid: true,
  showWatermark: true,
  typingSpeed: 42,
  cursorStyle: "bar",
  transitionStyle: "crossfade",
  exportQuality: "720p",
  soundEnabled: false,
  zoomEnabled: true,
  isPro: false,
  playing: true,
  currentTime: 0,
  lastCharCount: -1,
  activeTemplateId: TEMPLATES[0].id
};

const els = {
  canvas: document.getElementById("previewCanvas"),
  planBadge: document.getElementById("planBadge"),
  templateGrid: document.getElementById("templateGrid"),
  sceneList: document.getElementById("sceneList"),
  sceneTitle: document.getElementById("sceneTitle"),
  sceneLang: document.getElementById("sceneLang"),
  sceneMode: document.getElementById("sceneMode"),
  sceneCode: document.getElementById("sceneCode"),
  sceneDuration: document.getElementById("sceneDuration"),
  sceneFocusLine: document.getElementById("sceneFocusLine"),
  aspectGrid: document.getElementById("aspectGrid"),
  themeGrid: document.getElementById("themeGrid"),
  backdropGrid: document.getElementById("backdropGrid"),
  windowStyle: document.getElementById("windowStyle"),
  fontSizeRange: document.getElementById("fontSizeRange"),
  fontSizeVal: document.getElementById("fontSizeVal"),
  paddingRange: document.getElementById("paddingRange"),
  paddingVal: document.getElementById("paddingVal"),
  toggleLineNumbers: document.getElementById("toggleLineNumbers"),
  toggleLangBadge: document.getElementById("toggleLangBadge"),
  toggleGrid: document.getElementById("toggleGrid"),
  toggleWatermark: document.getElementById("toggleWatermark"),
  typingSpeed: document.getElementById("typingSpeed"),
  typingSpeedVal: document.getElementById("typingSpeedVal"),
  cursorStyle: document.getElementById("cursorStyle"),
  transitionStyle: document.getElementById("transitionStyle"),
  exportQuality: document.getElementById("exportQuality"),
  toggleSound: document.getElementById("toggleSound"),
  toggleZoom: document.getElementById("toggleZoom"),
  btnPlayPause: document.getElementById("btnPlayPause"),
  btnRestart: document.getElementById("btnRestart"),
  btnLoadPreset: document.getElementById("btnLoadPreset"),
  btnAddScene: document.getElementById("btnAddScene"),
  btnExportProject: document.getElementById("btnExportProject"),
  btnImportProject: document.getElementById("btnImportProject"),
  projectFileInput: document.getElementById("projectFileInput"),
  btnCopyPng: document.getElementById("btnCopyPng"),
  btnSnapshot: document.getElementById("btnSnapshot"),
  btnExportVideo: document.getElementById("btnExportVideo"),
  btnCancelExport: document.getElementById("btnCancelExport"),
  timelineScrubber: document.getElementById("timelineScrubber"),
  timeReadout: document.getElementById("timeReadout"),
  sceneCounter: document.getElementById("sceneCounter"),
  exportOverlay: document.getElementById("exportOverlay"),
  exportEngineBadge: document.getElementById("exportEngineBadge"),
  exportStatusText: document.getElementById("exportStatusText"),
  exportProgressBar: document.getElementById("exportProgressBar"),
  proModal: document.getElementById("proModal"),
  btnUnlockModal: document.getElementById("btnUnlockModal"),
  btnGetProSide: document.getElementById("btnGetProSide"),
  btnCloseModal: document.getElementById("btnCloseModal"),
  checkoutLink: document.getElementById("checkoutLink"),
  checkoutNote: document.getElementById("checkoutNote"),
  licenseInput: document.getElementById("licenseInput"),
  btnActivateKey: document.getElementById("btnActivateKey"),
  licenseFeedback: document.getElementById("licenseFeedback"),
  toastEl: document.getElementById("toast")
};

let timeline = computeTimeline(state.scenes, state.typingSpeed, state.transitionStyle);
let lastTick = performance.now();
let exportAbortController = null;
let toastTimer = null;

function init() {
  restoreSavedState();
  populateSelectOptions();
  bindTabs();
  bindSceneInputs();
  bindStyleInputs();
  bindTransportAndExport();
  bindModal();
  bindKeyboardShortcuts();
  rebuildTimeline(false);
  syncUI();
  requestAnimationFrame(loop);
}

function populateSelectOptions() {
  els.cursorStyle.innerHTML = CURSOR_STYLES.map(
    (c) => `<option value="${c.id}">${c.label}</option>`
  ).join("");
  els.transitionStyle.innerHTML = TRANSITION_STYLES.map(
    (t) => `<option value="${t.id}">${t.label}</option>`
  ).join("");
}

function restoreSavedState() {
  const savedKey = localStorage.getItem(LICENSE_KEY_STORAGE);
  if (savedKey && verifyLicenseKey(savedKey)) {
    state.isPro = true;
    state.showWatermark = false;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed.scenes) && parsed.scenes.length) {
      state.scenes = parsed.scenes.map((sc, i) => ({
        id: sc.id || `scene-${i + 1}`,
        title: sc.title || "untitled",
        lang: sc.lang || "javascript",
        mode: sc.mode || (sc.lang === "bash" ? "terminal" : "typewriter"),
        duration: Math.max(0.5, Number(sc.duration) || 2.0),
        focusLine: sc.focusLine !== undefined ? String(sc.focusLine) : "0",
        code: typeof sc.code === "string" ? sc.code : ""
      }));
      state.selectedSceneId = state.scenes[0].id;
    }

    if (typeof parsed.fontSize === "number") state.fontSize = parsed.fontSize;
    if (typeof parsed.padding === "number") state.padding = parsed.padding;
    if (typeof parsed.typingSpeed === "number") state.typingSpeed = parsed.typingSpeed;
    if (typeof parsed.showLineNumbers === "boolean") state.showLineNumbers = parsed.showLineNumbers;
    if (typeof parsed.showLangBadge === "boolean") state.showLangBadge = parsed.showLangBadge;
    if (typeof parsed.showGrid === "boolean") state.showGrid = parsed.showGrid;
    if (typeof parsed.soundEnabled === "boolean") state.soundEnabled = parsed.soundEnabled;
    if (typeof parsed.zoomEnabled === "boolean") state.zoomEnabled = parsed.zoomEnabled;

    const foundAspect = ASPECT_RATIOS.find((a) => a.id === parsed.aspectId);
    if (foundAspect) state.aspect = foundAspect;

    const foundTheme = EDITOR_THEMES.find((t) => t.id === parsed.themeId);
    if (foundTheme && (!foundTheme.pro || state.isPro)) state.theme = foundTheme;

    const foundBackdrop = BACKDROPS.find((b) => b.id === parsed.backdropId);
    if (foundBackdrop && (!foundBackdrop.pro || state.isPro)) state.backdrop = foundBackdrop;

    if (parsed.windowStyle && (parsed.windowStyle !== "retro" || state.isPro)) {
      state.windowStyle = parsed.windowStyle;
    }
    if (CURSOR_STYLES.some((c) => c.id === parsed.cursorStyle)) {
      state.cursorStyle = parsed.cursorStyle;
    }
    if (TRANSITION_STYLES.some((t) => t.id === parsed.transitionStyle)) {
      state.transitionStyle = parsed.transitionStyle;
    }
    if (parsed.exportQuality && (parsed.exportQuality === "720p" || state.isPro)) {
      state.exportQuality = parsed.exportQuality;
    }
    if (typeof parsed.showWatermark === "boolean" && state.isPro) {
      state.showWatermark = parsed.showWatermark;
    }
    if (typeof parsed.activeTemplateId === "string") {
      state.activeTemplateId = parsed.activeTemplateId;
    }
  } catch {
    // Ignore corrupted storage
  }
}

function saveState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        scenes: state.scenes,
        aspectId: state.aspect.id,
        themeId: state.theme.id,
        backdropId: state.backdrop.id,
        windowStyle: state.windowStyle,
        fontSize: state.fontSize,
        padding: state.padding,
        showLineNumbers: state.showLineNumbers,
        showLangBadge: state.showLangBadge,
        showGrid: state.showGrid,
        showWatermark: state.showWatermark,
        typingSpeed: state.typingSpeed,
        cursorStyle: state.cursorStyle,
        transitionStyle: state.transitionStyle,
        exportQuality: state.exportQuality,
        soundEnabled: state.soundEnabled,
        zoomEnabled: state.zoomEnabled,
        activeTemplateId: state.activeTemplateId
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function bindTabs() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    });
  });
}

function bindSceneInputs() {
  els.btnAddScene.addEventListener("click", () => {
    const id = `scene-${Date.now()}`;
    state.scenes.push({
      id,
      title: "app.py",
      lang: "python",
      mode: "typewriter",
      duration: 2.0,
      focusLine: "0",
      code: `def greet(name: str) -> str:\n    return f"Hello, {name}!"`
    });
    state.selectedSceneId = id;
    rebuildTimeline();
    syncUI();
  });

  const onFieldEdit = () => {
    const sc = getActiveScene();
    if (!sc) return;
    sc.title = els.sceneTitle.value;
    sc.lang = els.sceneLang.value;
    sc.mode = els.sceneMode.value;
    sc.code = els.sceneCode.value;
    sc.duration = Math.max(0.5, Number(els.sceneDuration.value) || 2.0);
    sc.focusLine = els.sceneFocusLine.value.trim() || "0";
    rebuildTimeline();
    renderSceneList();
  };

  [
    els.sceneTitle,
    els.sceneLang,
    els.sceneMode,
    els.sceneCode,
    els.sceneDuration,
    els.sceneFocusLine
  ].forEach((el) => el.addEventListener("input", onFieldEdit));

  // Support Tab indentation cleanly inside code textarea
  els.sceneCode.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    e.preventDefault();
    const start = els.sceneCode.selectionStart;
    const end = els.sceneCode.selectionEnd;
    const val = els.sceneCode.value;
    els.sceneCode.value = `${val.slice(0, start)}  ${val.slice(end)}`;
    els.sceneCode.selectionStart = els.sceneCode.selectionEnd = start + 2;
    onFieldEdit();
  });

  els.btnExportProject.addEventListener("click", () => {
    const payload = {
      version: 2,
      scenes: state.scenes,
      aspectId: state.aspect.id,
      themeId: state.theme.id,
      backdropId: state.backdrop.id,
      windowStyle: state.windowStyle,
      fontSize: state.fontSize,
      padding: state.padding,
      typingSpeed: state.typingSpeed,
      cursorStyle: state.cursorStyle,
      transitionStyle: state.transitionStyle
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `codereel-project-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast("Project JSON exported");
  });

  els.btnImportProject.addEventListener("click", () => {
    els.projectFileInput.click();
  });

  els.projectFileInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!Array.isArray(data.scenes) || !data.scenes.length) {
        throw new Error("Invalid project file: missing scenes.");
      }
      state.scenes = data.scenes.map((sc, idx) => ({
        id: sc.id || `imported-${idx + 1}`,
        title: sc.title || "untitled",
        lang: sc.lang || "javascript",
        mode: sc.mode || "typewriter",
        duration: Math.max(0.5, Number(sc.duration) || 2.0),
        focusLine: sc.focusLine !== undefined ? String(sc.focusLine) : "0",
        code: typeof sc.code === "string" ? sc.code : ""
      }));
      state.selectedSceneId = state.scenes[0].id;
      if (typeof data.typingSpeed === "number") state.typingSpeed = data.typingSpeed;
      if (typeof data.fontSize === "number") state.fontSize = data.fontSize;
      if (typeof data.padding === "number") state.padding = data.padding;
      state.currentTime = 0;
      state.playing = true;
      rebuildTimeline();
      syncUI();
      showToast(`Imported ${state.scenes.length} scene(s)`);
    } catch (err) {
      showToast(err.message || "Could not import project JSON", true);
    } finally {
      els.projectFileInput.value = "";
    }
  });
}

function bindStyleInputs() {
  els.windowStyle.addEventListener("change", () => {
    if (els.windowStyle.value === "retro" && !state.isPro) {
      els.windowStyle.value = state.windowStyle;
      openProModal();
      return;
    }
    state.windowStyle = els.windowStyle.value;
    saveState();
  });

  els.fontSizeRange.addEventListener("input", () => {
    state.fontSize = Number(els.fontSizeRange.value);
    els.fontSizeVal.textContent = state.fontSize;
    saveState();
  });

  els.paddingRange.addEventListener("input", () => {
    state.padding = Number(els.paddingRange.value);
    els.paddingVal.textContent = state.padding;
    saveState();
  });

  els.toggleLineNumbers.addEventListener("change", () => {
    state.showLineNumbers = els.toggleLineNumbers.checked;
    saveState();
  });

  els.toggleLangBadge.addEventListener("change", () => {
    state.showLangBadge = els.toggleLangBadge.checked;
    saveState();
  });

  els.toggleGrid.addEventListener("change", () => {
    state.showGrid = els.toggleGrid.checked;
    saveState();
  });

  els.toggleWatermark.addEventListener("change", () => {
    if (!els.toggleWatermark.checked && !state.isPro) {
      els.toggleWatermark.checked = true;
      openProModal();
      return;
    }
    state.showWatermark = els.toggleWatermark.checked;
    saveState();
  });

  els.typingSpeed.addEventListener("input", () => {
    state.typingSpeed = Number(els.typingSpeed.value);
    els.typingSpeedVal.textContent = state.typingSpeed;
    rebuildTimeline();
  });

  els.cursorStyle.addEventListener("change", () => {
    state.cursorStyle = els.cursorStyle.value;
    saveState();
  });

  els.transitionStyle.addEventListener("change", () => {
    state.transitionStyle = els.transitionStyle.value;
    rebuildTimeline();
  });

  els.exportQuality.addEventListener("change", () => {
    if (els.exportQuality.value !== "720p" && !state.isPro) {
      els.exportQuality.value = "720p";
      openProModal();
      return;
    }
    state.exportQuality = els.exportQuality.value;
    saveState();
  });

  els.toggleSound.addEventListener("change", () => {
    state.soundEnabled = els.toggleSound.checked;
    saveState();
  });

  els.toggleZoom.addEventListener("change", () => {
    state.zoomEnabled = els.toggleZoom.checked;
    saveState();
  });
}

function bindTransportAndExport() {
  els.btnPlayPause.addEventListener("click", () => {
    if (state.currentTime >= timeline.totalDuration) state.currentTime = 0;
    state.playing = !state.playing;
    els.btnPlayPause.textContent = state.playing ? "Pause" : "Play";
  });

  els.btnRestart.addEventListener("click", () => {
    state.currentTime = 0;
    state.playing = true;
    state.lastCharCount = -1;
    els.btnPlayPause.textContent = "Pause";
  });

  els.btnLoadPreset.addEventListener("click", () => {
    applyTemplate(TEMPLATES[0]);
  });

  els.timelineScrubber.addEventListener("input", () => {
    state.playing = false;
    els.btnPlayPause.textContent = "Play";
    const ratio = Number(els.timelineScrubber.value) / 1000;
    state.currentTime = ratio * timeline.totalDuration;
  });

  els.btnCopyPng.addEventListener("click", async () => {
    try {
      const blob = await renderPngBlob(state, state.currentTime);
      if (!blob) throw new Error("Failed to render PNG.");
      if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        showToast("PNG copied to clipboard");
      } else {
        exportPngSnapshot(state, state.currentTime);
        showToast("Clipboard unavailable — downloaded PNG instead");
      }
    } catch {
      exportPngSnapshot(state, state.currentTime);
      showToast("Downloaded PNG snapshot");
    }
  });

  els.btnSnapshot.addEventListener("click", () => {
    exportPngSnapshot(state, state.currentTime);
    showToast("PNG snapshot exported");
  });

  els.btnExportVideo.addEventListener("click", async () => {
    if (exportAbortController) return;
    const wasPlaying = state.playing;
    state.playing = false;
    exportAbortController = new AbortController();

    els.exportOverlay.classList.remove("hidden");
    els.exportProgressBar.style.width = "0%";
    els.exportEngineBadge.textContent = "Preparing deterministic encoder...";
    els.exportStatusText.textContent = "Initializing canvas frames...";

    try {
      const result = await exportWebmVideo(
        state,
        ({ pct, timeSec, totalSec, frame, totalFrames, fps, engine }) => {
          els.exportProgressBar.style.width = `${Math.round(pct * 100)}%`;
          els.exportEngineBadge.textContent = `${engine} · ${fps} fps`;
          els.exportStatusText.textContent = `Frame ${frame}/${totalFrames} (${timeSec.toFixed(1)}s / ${totalSec.toFixed(1)}s)`;
        },
        exportAbortController.signal
      );
      showToast(`Exported ${result.width}x${result.height} @ ${result.fps}fps (${result.engine})`);
    } catch (err) {
      if (err?.name === "AbortError") {
        showToast("Export cancelled");
      } else {
        showToast(err?.message || "Export failed.", true);
      }
    } finally {
      exportAbortController = null;
      els.exportOverlay.classList.add("hidden");
      state.playing = wasPlaying;
    }
  });

  els.btnCancelExport.addEventListener("click", () => {
    if (exportAbortController) {
      exportAbortController.abort();
    }
  });
}

function bindModal() {
  els.btnUnlockModal.addEventListener("click", openProModal);
  els.btnGetProSide.addEventListener("click", openProModal);
  els.btnCloseModal.addEventListener("click", () => els.proModal.classList.add("hidden"));
  els.proModal.addEventListener("click", (e) => {
    if (e.target === els.proModal) els.proModal.classList.add("hidden");
  });

  if (CHECKOUT_URL) {
    els.checkoutLink.href = CHECKOUT_URL;
    els.checkoutLink.textContent = `Buy Pro Pack (${PRO_PRICE_LABEL})`;
    els.checkoutNote.textContent = "Instant download & CRPRO license key right after checkout.";
  } else {
    els.checkoutLink.href = "#";
    els.checkoutLink.removeAttribute("target");
    els.checkoutLink.textContent = `Early-Bird ${PRO_PRICE_LABEL} — Checkout Opening Soon`;
    els.checkoutNote.textContent =
      "Payhip/Ko-fi checkout link is being wired. Already have an early-access key? Activate on the right.";
    els.checkoutLink.addEventListener("click", (e) => {
      if (!CHECKOUT_URL) {
        e.preventDefault();
        els.licenseInput.focus();
        showToast(`Early-bird ${PRO_PRICE_LABEL} checkout link coming right up — paste a key to test Pro.`);
      }
    });
  }

  els.btnActivateKey.addEventListener("click", () => {
    const key = els.licenseInput.value.trim().toUpperCase();
    if (verifyLicenseKey(key)) {
      localStorage.setItem(LICENSE_KEY_STORAGE, key);
      state.isPro = true;
      state.showWatermark = false;
      els.licenseFeedback.textContent = "CodeReel Pro activated!";
      els.licenseFeedback.style.color = "#34d399";
      saveState();
      syncUI();
      showToast("CodeReel Pro unlocked!");
      setTimeout(() => els.proModal.classList.add("hidden"), 850);
    } else {
      els.licenseFeedback.textContent = "Invalid key format. Check your receipt email.";
      els.licenseFeedback.style.color = "#f87171";
    }
  });
}

function bindKeyboardShortcuts() {
  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (!els.proModal.classList.contains("hidden")) {
      if (e.key === "Escape") els.proModal.classList.add("hidden");
      return;
    }
    if (e.code === "Space") {
      e.preventDefault();
      els.btnPlayPause.click();
    } else if (e.key === "r" || e.key === "R") {
      els.btnRestart.click();
    }
  });
}

function applyTemplate(template) {
  state.scenes = structuredClone(template.scenes);
  state.selectedSceneId = state.scenes[0].id;
  state.activeTemplateId = template.id;

  const recTheme = EDITOR_THEMES.find((t) => t.id === template.recommendedThemeId);
  if (recTheme && (!recTheme.pro || state.isPro)) {
    state.theme = recTheme;
  }
  const recBg = BACKDROPS.find((b) => b.id === template.recommendedBackdropId);
  if (recBg && (!recBg.pro || state.isPro)) {
    state.backdrop = recBg;
  }

  state.currentTime = 0;
  state.playing = true;
  state.lastCharCount = -1;
  rebuildTimeline();
  syncUI();
  showToast(`Loaded "${template.name}" template`);
}

function openProModal() {
  els.proModal.classList.remove("hidden");
}

function getActiveScene() {
  return state.scenes.find((s) => s.id === state.selectedSceneId) || state.scenes[0];
}

function rebuildTimeline(shouldSave = true) {
  timeline = computeTimeline(state.scenes, state.typingSpeed, state.transitionStyle);
  if (state.currentTime > timeline.totalDuration) {
    state.currentTime = 0;
  }
  if (shouldSave) saveState();
}

function syncUI() {
  els.canvas.width = state.aspect.width;
  els.canvas.height = state.aspect.height;
  els.planBadge.textContent = state.isPro ? "Pro Unlocked" : "Free Edition";
  els.planBadge.className = `plan-pill ${state.isPro ? "pro" : "free"}`;
  els.btnUnlockModal.textContent = state.isPro ? "Pro License" : `Unlock Pro (${PRO_PRICE_LABEL})`;
  const proCallout = document.querySelector(".pro-callout");
  if (proCallout) proCallout.classList.toggle("hidden", state.isPro);

  els.toggleLineNumbers.checked = state.showLineNumbers;
  els.toggleLangBadge.checked = state.showLangBadge;
  els.toggleGrid.checked = state.showGrid;
  els.toggleWatermark.checked = state.showWatermark;
  els.toggleSound.checked = state.soundEnabled;
  els.toggleZoom.checked = state.zoomEnabled;
  els.exportQuality.value = state.exportQuality;
  els.windowStyle.value = state.windowStyle;
  els.cursorStyle.value = state.cursorStyle;
  els.transitionStyle.value = state.transitionStyle;
  els.fontSizeRange.value = state.fontSize;
  els.fontSizeVal.textContent = state.fontSize;
  els.paddingRange.value = state.padding;
  els.paddingVal.textContent = state.padding;
  els.typingSpeed.value = state.typingSpeed;
  els.typingSpeedVal.textContent = state.typingSpeed;
  els.btnPlayPause.textContent = state.playing ? "Pause" : "Play";

  renderTemplates();
  renderSceneList();
  renderSceneEditor();
  renderStyleGrids();
}

function renderTemplates() {
  els.templateGrid.innerHTML = "";
  TEMPLATES.forEach((tpl) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `template-chip ${state.activeTemplateId === tpl.id ? "active" : ""}`;
    btn.title = tpl.description;
    btn.innerHTML = `<span class="tpl-name">${escapeHtml(tpl.name)}</span><span class="tpl-badge">${escapeHtml(tpl.badge)}</span>`;
    btn.addEventListener("click", () => applyTemplate(tpl));
    els.templateGrid.appendChild(btn);
  });
}

function renderSceneList() {
  els.sceneList.innerHTML = "";
  state.scenes.forEach((sc, idx) => {
    const item = document.createElement("div");
    item.className = `scene-item ${sc.id === state.selectedSceneId ? "active" : ""}`;
    item.innerHTML = `
      <div class="scene-item-meta">
        <span class="scene-item-title">${idx + 1}. ${escapeHtml(sc.title || "Untitled")}</span>
        <span class="scene-item-sub">${escapeHtml(sc.lang)} · ${escapeHtml(sc.mode)} · ${sc.duration}s</span>
      </div>
      <div class="scene-actions"></div>
    `;
    const actions = item.querySelector(".scene-actions");

    if (idx > 0) {
      actions.appendChild(makeSceneActionBtn("↑", "Move up", () => moveScene(idx, -1)));
    }
    if (idx < state.scenes.length - 1) {
      actions.appendChild(makeSceneActionBtn("↓", "Move down", () => moveScene(idx, 1)));
    }
    actions.appendChild(makeSceneActionBtn("⧉", "Duplicate scene", () => duplicateScene(idx)));

    if (state.scenes.length > 1) {
      const del = makeSceneActionBtn("×", "Delete scene", () => {
        state.scenes = state.scenes.filter((x) => x.id !== sc.id);
        if (state.selectedSceneId === sc.id) {
          state.selectedSceneId = state.scenes[0].id;
        }
        rebuildTimeline();
        syncUI();
      });
      del.classList.add("scene-delete");
      actions.appendChild(del);
    }

    item.addEventListener("click", () => {
      state.selectedSceneId = sc.id;
      const entry = timeline.entries.find((e) => e.scene.id === sc.id);
      if (entry) state.currentTime = entry.start + entry.transDelay;
      syncUI();
    });
    els.sceneList.appendChild(item);
  });
}

function makeSceneActionBtn(label, title, handler) {
  const btn = document.createElement("button");
  btn.className = "scene-icon-btn";
  btn.type = "button";
  btn.textContent = label;
  btn.title = title;
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    handler();
  });
  return btn;
}

function moveScene(index, delta) {
  const target = index + delta;
  if (target < 0 || target >= state.scenes.length) return;
  const copy = [...state.scenes];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved);
  state.scenes = copy;
  rebuildTimeline();
  syncUI();
}

function duplicateScene(index) {
  const src = state.scenes[index];
  if (!src) return;
  const clone = {
    ...structuredClone(src),
    id: `scene-${Date.now()}`,
    title: `${src.title} (copy)`
  };
  state.scenes.splice(index + 1, 0, clone);
  state.selectedSceneId = clone.id;
  rebuildTimeline();
  syncUI();
}

function renderSceneEditor() {
  const sc = getActiveScene();
  if (!sc) return;
  els.sceneTitle.value = sc.title;
  els.sceneLang.value = sc.lang;
  els.sceneMode.value = sc.mode;
  els.sceneCode.value = sc.code;
  els.sceneDuration.value = sc.duration;
  els.sceneFocusLine.value = sc.focusLine ?? "0";
}

function renderStyleGrids() {
  els.aspectGrid.innerHTML = "";
  ASPECT_RATIOS.forEach((ratio) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip-btn ${state.aspect.id === ratio.id ? "active" : ""}`;
    btn.textContent = ratio.label;
    btn.addEventListener("click", () => {
      state.aspect = ratio;
      saveState();
      syncUI();
    });
    els.aspectGrid.appendChild(btn);
  });

  els.themeGrid.innerHTML = "";
  EDITOR_THEMES.forEach((theme) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `swatch-btn ${state.theme.id === theme.id ? "active" : ""}`;
    btn.innerHTML = `
      <span class="swatch-dot" style="background:${theme.bg}"></span>
      <span class="swatch-label">${escapeHtml(theme.name)}</span>
      ${theme.pro && !state.isPro ? '<span class="lock-tag">PRO</span>' : ""}
    `;
    btn.addEventListener("click", () => {
      if (theme.pro && !state.isPro) {
        openProModal();
        return;
      }
      state.theme = theme;
      saveState();
      renderStyleGrids();
    });
    els.themeGrid.appendChild(btn);
  });

  els.backdropGrid.innerHTML = "";
  BACKDROPS.forEach((bg) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `swatch-btn ${state.backdrop.id === bg.id ? "active" : ""}`;
    btn.innerHTML = `
      <span class="swatch-dot" style="background:linear-gradient(135deg,${bg.colors[0]},${bg.colors[2]})"></span>
      <span class="swatch-label">${escapeHtml(bg.name)}</span>
      ${bg.pro && !state.isPro ? '<span class="lock-tag">PRO</span>' : ""}
    `;
    btn.addEventListener("click", () => {
      if (bg.pro && !state.isPro) {
        openProModal();
        return;
      }
      state.backdrop = bg;
      saveState();
      renderStyleGrids();
    });
    els.backdropGrid.appendChild(btn);
  });
}

function showToast(msg, isError = false) {
  if (!els.toastEl) return;
  els.toastEl.textContent = msg;
  els.toastEl.classList.toggle("error", isError);
  els.toastEl.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toastEl.classList.add("hidden");
  }, 3200);
}

function loop(now) {
  const dt = Math.min(0.1, (now - lastTick) / 1000);
  lastTick = now;

  if (state.playing) {
    state.currentTime += dt;
    if (state.currentTime >= timeline.totalDuration) {
      state.currentTime = 0;
      state.lastCharCount = -1;
    }
  }

  const ctx = els.canvas.getContext("2d");
  const { visibleChars, activeSceneIndex, totalScenes } = renderFrame(
    ctx,
    els.canvas.width,
    els.canvas.height,
    state,
    timeline,
    state.currentTime
  );

  if (state.playing && state.soundEnabled && visibleChars > state.lastCharCount) {
    playKeyClick();
  }
  state.lastCharCount = visibleChars;

  const pct = Math.round((state.currentTime / timeline.totalDuration) * 1000);
  els.timelineScrubber.value = String(pct);
  els.timeReadout.textContent = `${state.currentTime.toFixed(1)}s / ${timeline.totalDuration.toFixed(1)}s`;
  if (els.sceneCounter) {
    els.sceneCounter.textContent = `Scene ${activeSceneIndex + 1}/${totalScenes}`;
  }

  requestAnimationFrame(loop);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

init();
