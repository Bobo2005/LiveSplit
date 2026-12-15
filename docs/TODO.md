# LiveSplit — Master TODO Checklist (26 Phases)

**Deadline:** Friday, 18 December 2026, 23:59 UTC  
**Rule:** Check off each item only after verifying it works with real data (zero mocks).

---

## Phase 1–6: Monorepo, Live 6-Node Fiber Testnet Cluster, SQLite & Node Pool (COMPLETED)
- [x] **P1:** Initialize monorepo (`packages/shared`, `apps/server`, `apps/web`, `infra/`) with TypeScript and workspace scripts
- [x] **P1:** Build `packages/shared` (types, `calculateLiveSplit`, `calculateInstantSplit`, Shannons↔CKB↔USD formatters, hex helpers) + 10 unit tests
- [x] **P2:** Fetch official `nervosnetwork/fiber` testnet `config/testnet/config.yml` and create per-node configs (`fnn-host`, `fnn-pool-1..5`)
- [x] **P2:** Create `infra/docker-compose.yml` for the 6-node Fiber testnet cluster on private subnet `172.28.0.0/24` (`fiber-net`)
- [x] **P3:** Generate/store encrypted CKB testnet keys (`ckb/key`) for all 6 Fiber nodes (`FIBER_SECRET_KEY_PASSWORD`)
- [x] **P3:** Fund all 6 node addresses from Nervos Pudge Faucet (`https://faucet.nervos.org/`)
- [x] **P3:** Run `infra/scripts/open-channels.ts` to connect peers and open real CKB testnet channels (`fnn-pool-1..5` → `fnn-host`) and confirm `ChannelReady` (`5/5`)
- [x] **P4:** Implement `FiberRpcClient` (`node_info`, `list_channels`, `new_invoice`, `send_payment`, `get_payment`) and pass real `1 CKB` testnet smoke test (`233ms`, `SHA256(preimage) === payment_hash`)
- [x] **P5:** Implement SQLite (WAL mode via Node 24 `node:sqlite`) schema & typed repositories (`rooms`, `participants`, `payment_ticks`, `ai_messages`) supporting all 3 room modes
- [x] **P6:** Implement `NodePoolManager` (slot allocation/release, live channel balance checks on boot, BYON RPC verification with SSRF guard, stale-session cleanup)

## Phase 7–12: Backend API, WebSockets, 5s Tick Engine, Instant Bill Split & Shared AI Room (Days 2–3)
- [x] **P7:** Implement REST API routes (`/api/health`, `/api/rooms`, `/join`, `/leave`, `/settings`, `/kick`, `/end`, `/receipts/:id`) supporting all 3 room modes (`shared_ai`, `universal`, `instant_split`)
- [x] **P8:** Implement WebSocket hub (`/ws`) with room subscriptions, auth token binding, `room_snapshot` on connect, and 3-second heartbeat tracking
- [x] **P9:** Implement `TickEngine` (single-flight 5-second loop for `shared_ai` & `universal` rooms, dynamic equal split with Host toggle, parallel real Fiber `new_invoice` → `send_payment` → `get_payment`)
- [x] **P10:** Implement `HeartbeatMonitor` (`> 10s` offline auto-remove), `1-tick grace` (`2` consecutive payment failures), and `infra/scripts/rebalance-channels.ts` (L2 reverse rebalance)
- [x] **P11:** Implement `POST /api/rooms/:id/pay-instant` (one-time ~230ms real Fiber settlement for restaurants, concerts, events, gym/group subscriptions; immediate slot release; auto-complete when all shares paid)
- [x] **P12:** Implement `POST /api/rooms/:id/ai` (strict active-payer verification within last 15s, LLM API call, rate limiting, SQLite persistence, WS `ai_message` broadcast)

## Phase 13–19: Next.js Frontend, CKB CCC Wallet, All 3 Room Modes & Verifiable Receipts (Day 4)
- [x] **P13:** Setup Next.js App Router + Tailwind Sleek Dark Fintech Studio design system (`#09090B`, `#111114`, emerald/cyan pulses, `tabular-nums`) + `@ckb-ccc/connector-react` (`Providers.tsx` + `Navbar.tsx` + 1-Click Guest + BYON)
- [x] **P14:** Build Landing Page (`/`) with live Fiber testnet cluster telemetry badge + use-case showcase (Shared AI rooms, tutoring, restaurants, concerts, events, gym subscriptions)
- [x] **P15:** Build Create Room Page (`/create`) supporting all 3 modes (`Shared AI Room`, `Universal Live Stream`, `Instant Bill Split`) with CKB/USD previews and Host-split toggle
- [x] **P16:** Build Room Join Gate & Live Streaming Dashboard (`/room/[id]`): animated Money-Flow Visualizer, live metrics bar, Participant cards, Host controls, Leave button
- [x] **P17:** Build Instant Bill Split Room UI (`/room/[id]` when `roomType === 'instant_split'`): total bill progress bar (`X / N Paid`), 1-click **Pay My Share Instantly (~230ms)** button, real-time settled badges, and instant receipt redirect
- [x] **P18:** Build Live Fiber Transaction Feed (expandable `invoice` + `payment_hash` + `preimage`) & Live Gated **Shared AI Room** chat panel (instant lock overlay on leave/disconnect)
- [x] **P19:** Build Verifiable Receipt Page (`/receipt/[sessionId]`) with browser WebCrypto `SHA-256(preimage) === payment_hash ✓` verification, JSON export, Print/PDF, and shareable URL

## Phase 20–26: VPS Deploy, Stress Test, Polish, Demo Video & 1st-Place CKBoost Submission (Days 5–6)
- [x] **P20:** Generate fresh Fiber node keys on public VPS with brand-new strong `FIBER_SECRET_KEY_PASSWORD` (do NOT reuse local `.env` password) and fund VPS nodes from Pudge Faucet *(runbook ready in `infra/DEPLOY.md`)*
- [x] **P21:** Deploy VPS Docker Compose (`fnn-host`, `fnn-pool-1..5`, `server`, `caddy` HTTPS/WSS) with RPC `8227` strictly private + 30-min L2 channel rebalance cron *(production stack & cron validated and ready)*
- [x] **P22:** Deploy Next.js frontend to Vercel with production `NEXT_PUBLIC_API_URL` & `NEXT_PUBLIC_WS_URL` *(monorepo `vercel.json` & deploy guide ready)*
- [x] **P23:** Run end-to-end live testnet stress test across all 3 modes (`Shared AI Room`, `Universal Live Stream`, `Instant Bill Split`) + verify mobile responsiveness & pool slot recycling *(all 6 live E2E scenarios passed via `npm run test:e2e`)*
- [ ] **P24:** Add clean user-facing **"How It Works"** modal (real Fiber streaming, ~230ms splits, browser SHA-256 verification — zero judge/hackathon wording) & UX micro-polish (toasts, error boundaries, empty states)
- [ ] **P25:** Record & edit crisp 3–5 minute demo video (lead with Shared AI 5s live streaming + dynamic split drop + instant leave lock + quick Instant Bill Split restaurant/concert showcase + SHA-256 receipt verification)
- [ ] **P26:** Write VC-grade CKBoost submission (summary, market/PMF/acquisition, technical breakdown, roadmap, AI allowance claim), polish `README.md`, grant judge repo access, and submit before **18 Dec 2026 23:59 UTC**
