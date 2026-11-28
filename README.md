# CodeReel — Local-First Frame-Accurate Code & Terminal Demo Studio

Turn code snippets, git diffs, and terminal sessions into crisp **60fps animated demo videos and PNGs** right inside your browser. **Zero uploads, zero subscriptions, 100% client-side.**

## Features
- **Deterministic Frame-Exact Export**: Encodes via **WebCodecs `VideoEncoder` + pure-JS WebM muxer** (with frame-stepped `MediaRecorder` fallback) so 1080p/4K 60fps exports never drop frames or drift on slower machines.
- **Smart Terminal Motion**: Types shell commands realistically, pauses on Enter, and streams stdout/stderr lines with semantic checkmark/error/URL highlighting.
- **Multi-Line Syntax Engine**: Stateful tokenizer supporting **JavaScript/TypeScript, Python, Bash/Shell, Git Diff, JSON, Rust, Go, SQL, YAML, and HTML/CSS** (including block comments, triple quotes, and template literals).
- **1-Click Templates & Transitions**: Start from curated templates (SaaS Launch, CLI Quickstart, Before/After Diff, API + JSON, AI Agent, Rust Service) with smooth Tab Crossfade, Slide, or Fade scene transitions and range spotlighting (`4-6`).
- **Social-Ready Formats & Clipboard**: `16:9` (YouTube / Product Hunt), `1:1` (X / LinkedIn), and `9:16` (Shorts / Reels), plus 1-click **Copy PNG** and project `.json` import/export.

## Free vs. Pro ($1.49 Early-Bird One-Time)
- **Free Edition**: Unlimited local editing, 6 starter templates, 3 themes & backdrops, 720p 30fps WebM & PNG export (with subtle corner badge).
- **CodeReel Pro ($1.49 Early-Bird — priced near payment fees while validating v1)**:
  - Watermark-free **1080p & 4K 60fps** frame-exact exports
  - All **10 Editor Themes** & **10 Mesh Backdrops** + **Retro Terminal** chrome
  - Pre-unlocked standalone offline `.zip` + commercial license

## Run Locally
Serve the folder with any static HTTP server (ES modules require HTTP rather than `file://`):

```bash
npx serve .
# or: python -m http.server 4173
```
