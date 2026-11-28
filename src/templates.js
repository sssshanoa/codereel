import { PRO_PRICE_USD } from "./config.js";

export const TEMPLATES = [
  {
    id: "saas-launch",
    name: "SaaS Launch Reel",
    badge: "Default",
    description: "CLI install + checkout SDK + 3x speed git diff",
    recommendedThemeId: "midnight",
    recommendedBackdropId: "indigo-rose",
    scenes: [
      {
        id: "launch-1",
        title: "zsh — install",
        lang: "bash",
        mode: "terminal",
        duration: 1.5,
        focusLine: "0",
        code: `$ npx create-shipfast-app my-saas\n✔ Scaffolded Next.js + Tailwind + Auth\n✔ Provisioned Stripe & webhook routes\n✔ Ready in 1.4s — ship today.`
      },
      {
        id: "launch-2",
        title: "src/checkout.ts",
        lang: "javascript",
        mode: "typewriter",
        duration: 2.0,
        focusLine: "4-8",
        code: `import { createCheckout } from "@acme/pay";\n\nexport async function buyPro(userId: string) {\n  const session = await createCheckout({\n    plan: "lifetime-pro",\n    priceUsd: ${PRO_PRICE_USD},\n    instantDelivery: true\n  });\n  return session.url;\n}`
      },
      {
        id: "launch-3",
        title: "git diff — 3x faster",
        lang: "diff",
        mode: "line",
        duration: 2.2,
        focusLine: "0",
        code: `@@ -14,4 +14,4 @@\n- const res = await slowFetch(url);\n+ const res = await cachedEdgeFetch(url, { ttl: 60 });\n  return res.json();`
      }
    ]
  },
  {
    id: "cli-install",
    name: "CLI Quickstart",
    badge: "Shell",
    description: "Realistic terminal command typing + instant stdout stream",
    recommendedThemeId: "tokyo",
    recommendedBackdropId: "ocean-slate",
    scenes: [
      {
        id: "cli-1",
        title: "zsh — quickstart",
        lang: "bash",
        mode: "terminal",
        duration: 1.8,
        focusLine: "0",
        code: `$ npm i -g codereel-cli\n✔ Installed codereel@2.4.0 in 620ms\n$ codereel render demo.json --fps 60\n✔ Encoded 420 frames (1920x1080)\n✔ Saved https://cdn.example.dev/demo.webm`
      },
      {
        id: "cli-2",
        title: "codereel.yaml",
        lang: "yaml",
        mode: "line",
        duration: 1.8,
        focusLine: "2-4",
        code: `preset: "launch-clean"\nfps: 60\nresolution: "1080p"\ntransition: "crossfade"\nwatermark: false`
      }
    ]
  },
  {
    id: "git-diff",
    name: "Before / After Diff",
    badge: "Perf",
    description: "Show a dramatic refactor & passing test suite",
    recommendedThemeId: "midnight",
    recommendedBackdropId: "obsidian",
    scenes: [
      {
        id: "diff-1",
        title: "src/query.sql — N+1 fix",
        lang: "diff",
        mode: "line",
        duration: 2.2,
        focusLine: "0",
        code: `@@ -22,6 +22,5 @@\n- for (const id of ids) {\n-   await db.users.findUnique({ where: { id } });\n- }\n+ const users = await db.users.findMany({\n+   where: { id: { in: ids } }\n+ });`
      },
      {
        id: "diff-2",
        title: "vitest — benchmark",
        lang: "bash",
        mode: "terminal",
        duration: 1.8,
        focusLine: "0",
        code: `$ pnpm test --run bench/users.test.ts\nPASS batch query loads 500 rows in 4.2ms\n✔ 12 tests passed (94% faster p99)`
      }
    ]
  },
  {
    id: "api-endpoint",
    name: "API + JSON Response",
    badge: "Backend",
    description: "FastAPI / TS handler + live curl JSON output",
    recommendedThemeId: "tokyo",
    recommendedBackdropId: "indigo-rose",
    scenes: [
      {
        id: "api-1",
        title: "app/routes.py",
        lang: "python",
        mode: "typewriter",
        duration: 1.8,
        focusLine: "4-6",
        code: `@app.post("/v1/render")\nasync def render_clip(payload: ClipRequest):\n    \"\"\"Render deterministic 60fps clip.\"\"\"\n    job = await queue.enqueue(payload.model_dump())\n    return {"job_id": job.id, "status": "ready"}`
      },
      {
        id: "api-2",
        title: "curl — response",
        lang: "json",
        mode: "line",
        duration: 2.0,
        focusLine: "3",
        code: `{\n  "ok": true,\n  "job_id": "cr_9f82a1",\n  "fps": 60,\n  "duration_ms": 142\n}`
      }
    ]
  },
  {
    id: "ai-agent",
    name: "AI Agent Stream",
    badge: "AI",
    description: "Prompt CLI -> autonomous tool execution -> result",
    recommendedThemeId: "midnight",
    recommendedBackdropId: "ocean-slate",
    scenes: [
      {
        id: "ai-1",
        title: "agent — task run",
        lang: "bash",
        mode: "terminal",
        duration: 1.8,
        focusLine: "0",
        code: `$ agent run "Audit checkout latency and patch"\n❯ Scanning src/checkout.ts (14 files)\n❯ Found blocking sync call on line 42\n✔ Patched + verified 18/18 specs in 3.1s`
      },
      {
        id: "ai-2",
        title: "sql — latency log",
        lang: "sql",
        mode: "line",
        duration: 1.8,
        focusLine: "2",
        code: `SELECT route, ROUND(AVG(ms), 1) AS p50_ms\nFROM request_metrics\nWHERE deployed_at > NOW() - INTERVAL '1 hour'\nORDER BY p50_ms ASC LIMIT 3;`
      }
    ]
  },
  {
    id: "rust-service",
    name: "Rust Microservice",
    badge: "Systems",
    description: "Clean Axum endpoint + cargo test terminal output",
    recommendedThemeId: "tokyo",
    recommendedBackdropId: "obsidian",
    scenes: [
      {
        id: "rust-1",
        title: "src/main.rs",
        lang: "rust",
        mode: "typewriter",
        duration: 1.8,
        focusLine: "3-5",
        code: `async fn health() -> Json<Status> {\n    // Zero-alloc static health probe\n    Json(Status {\n        ok: true,\n        version: env!("CARGO_PKG_VERSION"),\n    })\n}`
      },
      {
        id: "rust-2",
        title: "cargo test",
        lang: "bash",
        mode: "terminal",
        duration: 1.7,
        focusLine: "0",
        code: `$ cargo test --release\n   Compiling edge-api v0.4.1\n✔ test health_returns_200 ... ok (0.4ms)\n✔ test result: ok. 14 passed; 0 failed`
      }
    ]
  }
];
