# LiveSplit — Session Handoff Document

**Last Updated:** 2026-12-13  
**Current Phase:** **Phases 1–23 COMPLETED & VERIFIED** → Ready for local browser testing & **Phases 24–26**  
**Workspace:** `c:\Users\USER\Downloads\LiveSplit`  

---

## 1. Current Project State

- **Completed (Phases 1–23):**
  - **Phases 1–4:** Monorepo (`packages/shared`, `apps/server`, `apps/web`, `infra/`), 6 live Dockerized Fiber testnet nodes (`fnn-host` + `fnn-pool-1..5` on `172.28.0.0/24`), funded via Pudge Faucet, `5/5` `ChannelReady` CKB channels (`24,500 CKB` liquidity), `FiberRpcClient` verified (`233ms`, `SHA256(preimage) === payment_hash`).
  - **Phases 5–12 (Complete Backend):** Node 24 built-in `node:sqlite` WAL DB + 4 typed repositories, `NodePoolManager` (with BYON SSRF protection), full REST API for all 3 room modes (`shared_ai`, `universal`, `instant_split`), `WsHub` (`/ws`), `TickEngine` (5s parallel real Fiber streaming), `HeartbeatMonitor` (`> 10s` disconnect auto-remove), `rebalance-channels.ts` (L2 reverse rebalance), `POST /api/rooms/:id/pay-instant` (~230ms zero-fee instant bill splits), and `POST /api/rooms/:id/ai` (Google Gemini `gemini-2.5-flash` strictly gated with HTTP `402 Payment Required`).
  - **Phases 13–19 (Complete Frontend):** Next.js 15 App Router + Sleek Dark Fintech Studio theme, `@ckb-ccc/connector-react` (`ClientPublicTestnet`), Landing Page (`/`) with live Fiber cluster telemetry, Create Room (`/create`) for all 3 modes, Live Room Dashboard (`/room/[id]`) with `FlowVisualizer`, `ParticipantList`, `InstantSplitPanel`, `SharedAiPanel` (with instant lock overlay), expandable `FiberLedger`, and `/receipt/[id]` with browser WebCrypto `SHA-256(preimage) === payment_hash ✓` verification + JSON/Print PDF export.
  - **Phases 20–23 (Deployment & Live E2E Stress Test):** `apps/server/Dockerfile`, `infra/Caddyfile`, `infra/docker-compose.prod.yml` (validated `EXIT_CODE=0`, zero exposed RPC ports), `apps/web/vercel.json`, `infra/DEPLOY.md` (enforcing fresh VPS keys + strong random `FIBER_SECRET_KEY_PASSWORD`), and `npm run test:e2e` passing **all 6 live Fiber testnet scenarios** in 14s with `5/5` pool slots cleanly released.
- **Remaining (Phases 24–26):**
  - **Phase 24:** Clean user-facing **"How It Works"** modal & UX micro-polish (zero judge/demo/hackathon wording in UI).
  - **Phase 25:** 3–5 minute demo video script & recording.
  - **Phase 26:** Root `README.md`, VC-grade `docs/ckboost-submission.md`, VPS + Vercel live deploy, and CKBoost submission before **Friday 18 December 2026, 23:59 UTC**.

---

## 2. Quick Local Run Commands

```powershell
# Verify 6 Fiber Docker nodes
npm run fiber:health

# Terminal 1 — Backend API + WebSocket server (:4000)
npm run dev:server

# Terminal 2 — Next.js Frontend (:3000)
npm run dev:web

# Full live E2E stress test against real Fiber testnet
npm run test:e2e
```

---

## 3. Rules for Any Resuming Agent / Session

- Always read `docs/memory.md` and `docs/TODO.md` first.
- **Zero mocks, zero demo modes, zero judge modes** — LiveSplit is a real consumer fintech product on Fiber Network.
- When deploying to the public VPS, ALWAYS generate fresh Fiber node keys with a brand-new strong `FIBER_SECRET_KEY_PASSWORD` (never reuse local `change_me_strong_password` or local `infra/fiber-data/`).
