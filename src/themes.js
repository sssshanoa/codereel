export const ASPECT_RATIOS = [
  { id: "16:9", label: "16:9 Wide", width: 1280, height: 720 },
  { id: "1:1", label: "1:1 Square", width: 1080, height: 1080 },
  { id: "9:16", label: "9:16 Reel", width: 720, height: 1280 }
];

export const CURSOR_STYLES = [
  { id: "bar", label: "Line Bar |" },
  { id: "block", label: "Block █" },
  { id: "underline", label: "Underline _" },
  { id: "none", label: "Hidden" }
];

export const TRANSITION_STYLES = [
  { id: "crossfade", label: "Tab Crossfade" },
  { id: "slide", label: "Slide Cards" },
  { id: "fade", label: "Fade & Lift" },
  { id: "cut", label: "Instant Cut" }
];

export const EDITOR_THEMES = [
  {
    id: "midnight",
    name: "Midnight",
    pro: false,
    bg: "#0f172a",
    header: "#162038",
    border: "rgba(148, 163, 184, 0.22)",
    dot: "#38bdf8",
    palette: {
      text: "#e2e8f0",
      muted: "#94a3b8",
      comment: "#64748b",
      keyword: "#c084fc",
      fn: "#38bdf8",
      string: "#4ade80",
      number: "#fbbf24",
      punct: "#94a3b8",
      diffAdd: "#4ade80",
      diffDel: "#f87171"
    }
  },
  {
    id: "tokyo",
    name: "Tokyo Night",
    pro: false,
    bg: "#1a1b26",
    header: "#202230",
    border: "rgba(122, 162, 247, 0.22)",
    dot: "#7aa2f7",
    palette: {
      text: "#c0caf5",
      muted: "#787c99",
      comment: "#565f89",
      keyword: "#bb9af7",
      fn: "#7aa2f7",
      string: "#9ece6a",
      number: "#ff9e64",
      punct: "#89ddff",
      diffAdd: "#9ece6a",
      diffDel: "#f7768e"
    }
  },
  {
    id: "github-light",
    name: "Paper Light",
    pro: false,
    bg: "#ffffff",
    header: "#f3f4f6",
    border: "rgba(15, 23, 42, 0.14)",
    dot: "#2563eb",
    light: true,
    palette: {
      text: "#1f2937",
      muted: "#6b7280",
      comment: "#9ca3af",
      keyword: "#7c3aed",
      fn: "#2563eb",
      string: "#059669",
      number: "#d97706",
      punct: "#4b5563",
      diffAdd: "#16a34a",
      diffDel: "#dc2626"
    }
  },
  {
    id: "dracula-pro",
    name: "Dracula Luxe",
    pro: true,
    bg: "#1e1f29",
    header: "#262836",
    border: "rgba(255, 121, 198, 0.25)",
    dot: "#ff79c6",
    palette: {
      text: "#f8f8f2",
      muted: "#9aa2c5",
      comment: "#6272a4",
      keyword: "#ff79c6",
      fn: "#50fa7b",
      string: "#f1fa8c",
      number: "#bd93f9",
      punct: "#8be9fd",
      diffAdd: "#50fa7b",
      diffDel: "#ff5555"
    }
  },
  {
    id: "cyber-amber",
    name: "CRT Amber",
    pro: true,
    bg: "#120d05",
    header: "#1d1508",
    border: "rgba(251, 191, 36, 0.3)",
    dot: "#fbbf24",
    palette: {
      text: "#fde68a",
      muted: "#b45309",
      comment: "#92400e",
      keyword: "#fbbf24",
      fn: "#fcd34d",
      string: "#fef3c7",
      number: "#f59e0b",
      punct: "#d97706",
      diffAdd: "#84cc16",
      diffDel: "#ef4444"
    }
  },
  {
    id: "emerald-noir",
    name: "Emerald Noir",
    pro: true,
    bg: "#071512",
    header: "#0c211c",
    border: "rgba(52, 211, 153, 0.26)",
    dot: "#34d399",
    palette: {
      text: "#d1fae5",
      muted: "#6ee7b7",
      comment: "#047857",
      keyword: "#34d399",
      fn: "#2dd4bf",
      string: "#a7f3d0",
      number: "#fde047",
      punct: "#6ee7b7",
      diffAdd: "#4ade80",
      diffDel: "#fb7185"
    }
  },
  {
    id: "nordic-frost",
    name: "Nordic Frost",
    pro: true,
    bg: "#1b222c",
    header: "#232c39",
    border: "rgba(136, 192, 208, 0.25)",
    dot: "#88c0d0",
    palette: {
      text: "#eceff4",
      muted: "#9aa8bd",
      comment: "#616e88",
      keyword: "#81a1c1",
      fn: "#88c0d0",
      string: "#a3be8c",
      number: "#ebcb8b",
      punct: "#8fbcbb",
      diffAdd: "#a3be8c",
      diffDel: "#bf616a"
    }
  },
  {
    id: "synthwave",
    name: "Synthwave 84",
    pro: true,
    bg: "#1a102b",
    header: "#24163b",
    border: "rgba(244, 114, 182, 0.28)",
    dot: "#f472b6",
    palette: {
      text: "#f8fafc",
      muted: "#c084fc",
      comment: "#7e5bef",
      keyword: "#f472b6",
      fn: "#22d3ee",
      string: "#fde047",
      number: "#fb923c",
      punct: "#38bdf8",
      diffAdd: "#4ade80",
      diffDel: "#fb7185"
    }
  },
  {
    id: "catppuccin-mocha",
    name: "Catppuccin Mocha",
    pro: true,
    bg: "#1e1e2e",
    header: "#181825",
    border: "rgba(203, 166, 247, 0.25)",
    dot: "#cba6f7",
    palette: {
      text: "#cdd6f4",
      muted: "#a6adc8",
      comment: "#6c7086",
      keyword: "#cba6f7",
      fn: "#89b4fa",
      string: "#a6e3a1",
      number: "#fab387",
      punct: "#94e2d5",
      diffAdd: "#a6e3a1",
      diffDel: "#f38ba8"
    }
  },
  {
    id: "one-dark-pro",
    name: "One Dark Pro",
    pro: true,
    bg: "#21252b",
    header: "#282c34",
    border: "rgba(97, 175, 239, 0.24)",
    dot: "#61afef",
    palette: {
      text: "#abb2bf",
      muted: "#848b98",
      comment: "#5c6370",
      keyword: "#c678dd",
      fn: "#61afef",
      string: "#98c379",
      number: "#d19a66",
      punct: "#56b6c2",
      diffAdd: "#98c379",
      diffDel: "#e06c75"
    }
  }
];

export const BACKDROPS = [
  { id: "indigo-rose", name: "Indigo Rose", pro: false, colors: ["#312e81", "#6d28d9", "#be185d"] },
  { id: "ocean-slate", name: "Ocean Slate", pro: false, colors: ["#0f172a", "#0369a1", "#14b8a6"] },
  { id: "obsidian", name: "Obsidian", pro: false, colors: ["#090b10", "#111827", "#1e293b"] },
  { id: "sunset-glow", name: "Sunset Mesh", pro: true, colors: ["#7c2d12", "#db2777", "#6366f1"] },
  { id: "aurora-mint", name: "Aurora Mint", pro: true, colors: ["#064e3b", "#0f766e", "#3b82f6"] },
  { id: "titanium", name: "Titanium", pro: true, colors: ["#18181b", "#3f3f46", "#52525b"] },
  { id: "cyber-orchid", name: "Cyber Orchid", pro: true, colors: ["#4c1d95", "#a21caf", "#0ea5e9"] },
  { id: "solar-gold", name: "Solar Amber", pro: true, colors: ["#451a03", "#b45309", "#be123c"] },
  { id: "midnight-plum", name: "Midnight Plum", pro: true, colors: ["#1e1b4b", "#581c87", "#0f172a"] },
  { id: "emerald-abyss", name: "Emerald Abyss", pro: true, colors: ["#022c22", "#065f46", "#0f172a"] }
];
