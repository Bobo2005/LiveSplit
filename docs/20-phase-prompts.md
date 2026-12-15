# LiveSplit — 26-Phase Build Prompt Guide (Zero-Mistake Execution)

> **How to use this guide:** Execute these 26 prompts **in exact order**. Do not skip a phase or move to the next phase until the **Verification Gate** passes. Every prompt references `docs/memory.md` and `docs/architecture.md` so the AI agent never drifts, never introduces mock/demo payment modes, and always uses exact Fiber Network (`Fibt`) and CKB CCC specifications.
>
> **Status:** Phases 1–6 are **COMPLETED** and verified live against your 6-node Fiber testnet cluster (`233ms` settlement, `SHA256(preimage) === payment_hash`). Continue from **Phase 7** below!

---

## Phases 1–6 (COMPLETED & VERIFIED)
- **Phase 1 (DONE):** Monorepo scaffold (`packages/shared`, `apps/server`, `apps/web`, `infra/`) + `calculateLiveSplit` + `calculateInstantSplit` + Shannons/hex helpers (`10/10` tests passed).
- **Phase 2 (DONE):** Official `nervosnetwork/fiber` testnet configs (`fnn-host` + `fnn-pool-1..5`) + `infra/docker-compose.yml` on private subnet `172.28.0.0/24` + key init scripts.
- **Phase 3 (DONE):** Funded all 6 nodes on CKB Pudge testnet + opened `5/5` real `ChannelReady` CKB channels (`4,900 CKB` each, `24,500 CKB` total liquidity).
- **Phase 4 (DONE):** `FiberRpcClient` + live `1 CKB` `new_invoice` → `send_payment` smoke test (`233ms`, `0x0` fee, `VERIFIED: SHA256(preimage) === payment_hash`).
- **Phase 5 (DONE):** SQLite WAL database (`node:sqlite` `DatabaseSync`) + `RoomRepository`, `ParticipantRepository`, `PaymentTickRepository`, `AiMessageRepository` (`5/5` tests passed, all 3 room modes supported).
- **Phase 6 (DONE):** `NodePoolManager` with live `5/5` pool discovery, atomic allocate/release, and BYON SSRF protection (`7/7` server tests passed).

---

## Phase 7: REST API Routes & Security Hardening (All 3 Room Modes)
**Goal:** Implement the complete REST API for room creation (`shared_ai`, `universal`, `instant_split`), joining, leaving, host controls, health telemetry, and verifiable receipts.

### Prompt
```text
Read docs/memory.md and docs/architecture.md (Section 5: REST API).
Execute Phase 7 of LiveSplit:
1. In apps/server, install `express`, `cors`, `ws`, `@types/express`, `@types/cors`, `@types/ws`.
2. Set up Express in apps/server/src/index.ts with CORS (configured for `FRONTEND_ORIGIN`), JSON body parsing, request validation via `zod`, and clean error middleware.
3. Implement routes in apps/server/src/routes/:
   - `GET /api/health` -> live Fiber cluster status (`NodePoolManager.getClusterStatus()`) + CKB/USD reference rate.
   - `POST /api/rooms` -> validates:
     * `title`, `roomType` (`'shared_ai' | 'universal' | 'instant_split'`), `includeHostInSplit`, `maxParticipants` (1..5), optional `password` (hashed with Node `crypto.scryptSync` + random salt), optional `resourceUrl`/`resourceNotes`, `hostName`, optional `hostWalletAddress`.
     * For `'shared_ai'` and `'universal'`: requires `ratePerMinCkb >= 1`.
     * For `'instant_split'`: requires `totalBillCkb >= 1` and `targetPayers >= 2` (up to 20).
     * Generates secure `hostToken` and returns `{ room, hostToken, joinUrl }`.
   - `GET /api/rooms/:id` -> returns public room metadata + active participant count + projected share (live per-min share for streaming rooms OR exact per-person bill share for `instant_split`). Never leaks `password_hash`, `host_token`, or gated `resource_url`/`resource_notes` unless authenticated.
   - `POST /api/rooms/:id/join` -> checks room is active, verifies password if set, checks maxParticipants, allocates Fiber pool slot (for `ccc_bridge` or `guest_pool`) or validates `byon_rpc`, inserts participant, returns `{ participant, sessionToken }`.
   - `POST /api/rooms/:id/leave` -> authenticates `x-session-token`, marks participant `left`, releases Fiber pool slot.
   - `PATCH /api/rooms/:id/settings` -> authenticates `x-host-token`, updates `includeHostInSplit`.
   - `POST /api/rooms/:id/kick` -> authenticates `x-host-token`, removes target participant and releases slot.
   - `POST /api/rooms/:id/end` -> authenticates `x-host-token`, marks room `ended`, releases all pool slots.
   - `GET /api/receipts/:roomId` -> returns full session summary, per-participant aggregates (duration, avg rate, total CKB/USD, ticks settled), and every settled `payment_tick` including `invoice_address`, `payment_hash`, and `payment_preimage`.
```
**Verification Gate:** Server starts cleanly on port 4000, `/api/health` returns 5/5 healthy Fiber slots, and creating/joining/leaving both a `shared_ai` room and an `instant_split` room works via HTTP tests.

---

## Phase 8: WebSocket Hub & Real-Time Room State
**Goal:** Wire real-time bi-directional WebSockets for instant dashboard updates and 3-second participant heartbeats.

### Prompt
```text
Read docs/memory.md and docs/architecture.md (Section 5: WebSocket Protocol).
Execute Phase 8 of LiveSplit:
1. Attach a `ws` WebSocketServer to the HTTP server at path `/ws` in apps/server/src/ws/WsHub.ts.
2. Support connection query params: `?roomId=<id>&token=<hostToken|sessionToken>&role=<host|participant|viewer>`.
3. On connection:
   - Authenticate token (identify Host, specific Participant, or public Viewer).
   - Subscribe socket to `roomId`.
   - Immediately send `room_snapshot` containing room metadata, active & past participants (with individual totals), current `liveSplit` (or instant-split progress), recent 50 payment ticks, AI messages (if `shared_ai`), and gated resource fields ONLY if authenticated as Host or actively `paying` Participant.
4. On incoming message `{ type: "heartbeat" }`:
   - Update `last_heartbeat_at` in SQLite for that participant.
5. Expose clean broadcast methods (`broadcastToRoom`, `sendToParticipant`) and wire them into all Phase 7 REST routes (`participant_joined`, `participant_left`, `settings_updated`, `room_ended`).
```
**Verification Gate:** Two WebSocket clients connected to the same room receive `room_snapshot` and live broadcast events in `< 100ms`.

---

## Phase 9: 5-Second Fiber Billing Tick Engine (`shared_ai` & `universal`)
**Goal:** Build the core engine that streams real Fiber testnet invoices and payments every 5 seconds for every active participant in live streaming rooms.

### Prompt
```text
Read docs/memory.md and docs/architecture.md (Section 6: 5-Second Billing Tick Engine).
Execute Phase 9 of LiveSplit:
1. Create apps/server/src/engine/TickEngine.ts:
   - Runs ONLY for live streaming rooms (`roomType === 'shared_ai' || roomType === 'universal'`). Never runs a 5s timer for `instant_split` rooms.
   - Manages one 5,000ms interval timer per active room (started when first participant joins, cleared when room ends or has 0 active participants).
   - Enforces a single-flight lock (`isTicking` per room) so ticks never overlap.
   - On each 5-second tick:
     a. Fetch active participants (`status IN ('paying', 'grace_warning')`). If 0, stop timer.
     b. Compute `liveSplit = calculateLiveSplit({ ratePerMinShannons, activeParticipants: list.length, includeHostInSplit })`.
     c. Increment `tickNumber` for the room.
     d. In parallel (`Promise.allSettled`) for each active participant:
        - Call `hostClient.newInvoice({ amountShannons: liveSplit.tickShannons, description: "LiveSplit room:<id> tick:<n>", expirySeconds: 60 })`.
        - Call participant's `FiberRpcClient.sendPaymentAndConfirm(invoiceAddress, 4000)`.
        - If `Success`: reset `consecutive_failures = 0`, set `status = 'paying'`, persist `payment_tick` with `status = 'success'`, `invoice_address`, `payment_hash`, `payment_preimage`, `latency_ms`, and broadcast `tick_settled` with updated totals and `liveSplit`.
        - If `Failed`: increment `consecutive_failures`, persist failed tick record, and hand off to failure-grace handler (Phase 10).
2. Wire `TickEngine` into `/join`, `/leave`, `/kick`, and `/end` routes.
Zero mocks — every tick MUST execute real Fiber testnet RPCs.
```
**Verification Gate:** Joining a `shared_ai` room with 2 participants triggers real 5-second Fiber testnet invoices & payments in parallel, logged in SQLite with real `payment_hash` and `payment_preimage`, and broadcast over WebSockets.

---

## Phase 10: Heartbeat Monitor, 1-Tick Grace & L2 Channel Rebalancer
**Goal:** Enforce "pay only while present" on disconnects/failures and keep the testnet channel pool infinitely liquid.

### Prompt
```text
Read docs/memory.md and docs/architecture.md.
Execute Phase 10 of LiveSplit:
1. Create apps/server/src/engine/HeartbeatMonitor.ts:
   - Runs every 2 seconds across all active live streaming rooms (`shared_ai`, `universal`).
   - Any participant with `status IN ('paying', 'grace_warning')` and `Date.now() - last_heartbeat_at > 10_000` is immediately marked `left` (reason: `'disconnected'`), their Fiber pool slot is released, and `participant_left` with the newly rebalanced `liveSplit` is broadcast to the room.
2. Complete failure-grace logic in `TickEngine`:
   - Failure #1: set participant `status = 'grace_warning'`, broadcast `tick_failed` (keeps them in room for 1 grace tick).
   - Failure #2 (2 consecutive failures): immediately mark `left` (reason: `'payment_failed'`), release Fiber pool slot, broadcast `participant_left` with rebalanced `liveSplit`.
3. Create infra/scripts/rebalance-channels.ts (and root script `npm run fiber:rebalance`):
   - Checks `list_channels` on `fnn-pool-1..5`.
   - If any pool node's `local_balance` drops below 20% of channel capacity while `fnn-host` has `remote_balance`, creates an invoice on `fnn-pool-N` and pays it from `fnn-host` over the exact same open Fiber channel (instant L2 rebalance, zero L1 fees!).
```
**Verification Gate:** Killing a participant's WebSocket auto-removes them within ~10s and rebalances remaining participants on the next 5s tick; `npm run fiber:rebalance` runs cleanly against the live cluster.

---

## Phase 11: Instant Bill Split Settlement Engine (`POST /api/rooms/:id/pay-instant`)
**Goal:** Power 1-click ~230ms zero-fee group bill splitting for restaurants, concerts, events, and shared gym/tool subscriptions on real Fiber testnet.

### Prompt
```text
Read docs/memory.md, docs/prd.md (FR-3), and docs/architecture.md.
Execute Phase 11 of LiveSplit:
1. Implement `POST /api/rooms/:id/pay-instant` in apps/server/src/routes/rooms.ts (or instant.ts):
   - Verifies room exists, `roomType === 'instant_split'`, and `status === 'active'`.
   - Authenticates caller via `x-session-token` (participant must not have already settled their share).
   - Computes exact equal share using `calculateInstantSplit({ totalBillShannons, targetPayers, includeHostInSplit })`.
   - Executes **1 real Fiber testnet payment**:
     * `hostClient.newInvoice({ amountShannons: perPersonShareShannons, description: "LiveSplit bill:<id> payer:<name>", expirySeconds: 120 })`
     * `participantClient.sendPaymentAndConfirm(invoiceAddress, 5000)`
   - On `Success`:
     * Inserts settled `payment_tick` (`tickNumber = 1`, `invoice_address`, `payment_hash`, `payment_preimage`, `latency_ms`) into SQLite.
     * Immediately marks participant `left` (settled) and **releases their Fiber pool slot** so even groups larger than 5 people can split a bill sequentially using the 5-node pool!
     * Broadcasts `tick_settled` to the room so Host and friends see live progress (`2 / 3 Paid`!).
     * Checks if total settled participants >= `expectedParticipantPayers`; if so, auto-ends the room (`status = 'ended'`) and broadcasts `room_ended` with `/receipt/<roomId>`.
   - Returns `{ tick, roomTotals, paidCount, expectedPayers, completed, receiptUrl }`.
Zero mocks — must settle a real Fiber testnet payment!
```
**Verification Gate:** Creating a `300 CKB` dinner bill for 3 people (`includeHostInSplit = true`) and paying from 2 participants settles 2 real `100 CKB` Fiber payments (~230ms each), auto-completes the bill, releases both pool slots, and produces a SHA-256 verifiable receipt.

---

## Phase 12: Live Payment-Gated Shared AI Room Backend (`POST /api/rooms/:id/ai`)
**Goal:** Implement the real collaborative AI prompt endpoint strictly gated by active 5-second Fiber payment streaming.

### Prompt
```text
Read docs/memory.md, docs/prd.md (FR-6), and docs/architecture.md.
Execute Phase 12 of LiveSplit:
1. Create apps/server/src/ai/AiService.ts supporting any OpenAI-compatible LLM provider via env vars (`LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` — e.g., OpenAI `gpt-4o-mini`, Gemini OpenAI-compat, or OpenRouter).
2. Implement `POST /api/rooms/:id/ai` in apps/server/src/routes/ai.ts:
   - Verify room exists, `room_type === 'shared_ai'`, and `status === 'active'`.
   - Strict Payment Gate:
     * Caller must provide either valid `x-host-token` OR valid `x-session-token`.
     * If Participant: verify `participant.status === 'paying'` AND (`getLastSettledTickForParticipant(participant.id)` was settled within the last `15_000ms` OR joined within the last `6_000ms` awaiting first tick).
     * Otherwise return HTTP `402 Payment Required` with `{ error: "Active Fiber payment stream required to use Shared AI Room" }`.
   - Add per-room rate limiting (max 15 prompts/minute) and max prompt length (2,000 chars).
   - Persist user prompt in `ai_messages` and broadcast `ai_message` via WS immediately.
   - Pass last 12 room messages as context to `AiService.complete()`, persist assistant response, and broadcast `ai_message` via WS.
```
**Verification Gate:** Active paying participant receives real AI answers broadcast to the room; calling `/api/rooms/:id/ai` after clicking Leave immediately returns `402 Payment Required`.

---

## Phase 13: Next.js Dark Fintech Design System & CKB CCC Wallet Connect
**Goal:** Build the Sleek Dark Fintech Studio UI shell and real CKB Connect Wallet (`@ckb-ccc/connector-react`) + 1-Click Guest Testnet Wallet selector.

### Prompt
```text
Read docs/memory.md and docs/prd.md (FR-1, FR-2, Section 5).
Execute Phase 13 of LiveSplit:
1. Initialize apps/web with Next.js (App Router), React, TypeScript, and Tailwind CSS configured for the Sleek Dark Fintech Studio theme:
   - Background: `#09090B`, Card surface: `#111114`, Subtle border: `rgba(255,255,255,0.08)`
   - Accents: Emerald `#10B981`, Cyan `#06B6D4`, Amber `#F59E0B`, Rose `#F43F5E`
   - Fonts: `Inter` for UI + `JetBrains Mono` with `tabular-nums` for all live CKB/USD counters, timers, and hashes.
2. Install `@ckb-ccc/connector-react` and `lucide-react`.
3. Create apps/web/src/components/Providers.tsx (`"use client"`) wrapping `<ccc.Provider name="LiveSplit">` and a `WalletContext` tracking:
   - `ccc_bridge` (connected CKB wallet address via `ccc.useCcc()`)
   - `guest_pool` (1-Click Guest Testnet Wallet)
   - `byon_rpc` (optional user-supplied Fiber node RPC URL)
4. Create apps/web/src/components/Navbar.tsx with LiveSplit logo, live Fiber Testnet (`Fibt`) status pill (polling `/api/health`), and the **Connect Wallet** button (opening CCC modal or showing connected address + disconnect).
5. Create apps/web/src/lib/api.ts (typed REST client) and apps/web/src/lib/useRoomSocket.ts (WebSocket hook with auto-reconnect and 3-second heartbeat emitter).
```
**Verification Gate:** `npm run build --workspace=@livesplit/web` succeeds; clicking **Connect Wallet** opens the real CKB CCC wallet picker modal (JoyID, MetaMask, OKX, etc.) with zero Next.js SSR/hydration errors.

---

## Phase 14: Landing Page (`/`) & Live Network Telemetry
**Goal:** Craft a 1st-place first impression showcasing both 5-second live streaming and instant group bill splits on real Fiber testnet.

### Prompt
```text
Read docs/memory.md and docs/prd.md (FR-1).
Execute Phase 14 of LiveSplit:
1. Build apps/web/src/app/page.tsx (Landing Page):
   - Crisp hero headline: real-time multi-party cost splitting powered by Fiber Network (5-second pay-per-use streams + ~230ms instant bill splits).
   - Live Fiber Testnet Cluster Card showing real data from `GET /api/health`: Host node pubkey prefix, `5/5` ready open CKB channels, available pool slots, and "100% Live Fiber Testnet • Zero Mocks" badge.
   - Primary CTA: **Create a LiveSplit Room** (`/create`) + inline **Join Room by ID/Link** input.
   - Two clear pillars:
     * **Live 5-Second Streaming:** Shared AI Compute Rooms, Live Tutoring/Study Rooms, Coworking & Paid Tools (pay only while present; rate drops live as friends join).
     * **Instant ~230ms Bill Splits:** Restaurants, Concert Tickets, Group Events, Shared Gym & Tool Subscriptions (zero-fee instant Fiber settlement with one unified receipt).
   - Clean 3-step visual flow ("Create & Share Link" → "Stream or Settle on Fiber" → "Verify SHA-256 Receipt").
```
**Verification Gate:** Landing page renders cleanly at desktop & mobile widths and displays real live telemetry from `/api/health`.

---

## Phase 15: Create Room Page (`/create`) — All 3 Modes
**Goal:** Build a frictionless 15-second room creation flow for Shared AI Room, Universal Live Stream, and Instant Bill Split.

### Prompt
```text
Read docs/memory.md and docs/prd.md (FR-3).
Execute Phase 15 of LiveSplit:
1. Build apps/web/src/app/create/page.tsx:
   - Mode selector cards (3 clear tabs):
     1) **Shared AI Room** (`shared_ai` — Recommended, live 5s stream + gated AI workspace)
     2) **Universal Live Stream** (`universal` — live 5s stream for tutoring, coworking, gaming, paid tools + gated resource URL/notes)
     3) **Instant Bill Split** (`instant_split` — one-time ~230ms settlement for restaurants, concerts, events, shared gym/tool subscriptions)
   - Dynamic pricing form:
     * For `shared_ai` & `universal`: Total Room Rate/min presets (`12`, `30`, `60 CKB/min`) + custom input, live USD/min + per-5s-tick preview, Max Participants (1–5).
     * For `instant_split`: Quick use-case presets ("Restaurant Dinner", "Concert Tickets", "Shared Gym / Subscription"), Total Bill (CKB + USD equivalent), Number of People Splitting (`2`–`20`), live per-person share preview.
   - **"Include Host in split"** toggle with clear live math preview.
   - Host Name (auto-filled from connected CKB wallet or editable), optional Password, and optional Gated Resource URL/Notes.
   - Submitting calls `POST /api/rooms`, stores `hostToken` in localStorage for that room, and redirects to `/room/[id]`.
```
**Verification Gate:** Host can create rooms in all 3 modes (`shared_ai`, `universal`, `instant_split`) and land directly on `/room/[id]` with a 1-click copyable invite link.

---

## Phase 16: Room Join Gate & Live Streaming Dashboard (`/room/[id]`)
**Goal:** Build the centerpiece real-time streaming dashboard with animated money-flow visualizer, live equal-split counters, and Host/Participant controls.

### Prompt
```text
Read docs/memory.md and docs/prd.md (FR-4, FR-5).
Execute Phase 16 of LiveSplit:
1. Build apps/web/src/app/room/[id]/page.tsx handling:
   - **Join Gate (for visitors not yet joined):**
     * Shows room title, mode badge, rate/bill details, active participants, and **projected your share** right now.
     * Display Name + Password input (if protected).
     * Wallet Mode selector: (1) Connected CKB Wallet (CCC), (2) 1-Click Guest Testnet Wallet, (3) Connect Own Fiber Node (BYON RPC).
     * Primary CTA adapts to mode: **Join & Start Streaming (5s Fiber Ticks)** or **Join to Pay Your Share**.
   - **Live Streaming Dashboard (for `shared_ai` and `universal`):**
     * Top bar: Room title, `LIVE ON FIBER TESTNET` pulse badge, elapsed timer (`MM:SS`), **Copy Invite Link**, **End Session** (Host) or **Leave Session** (Participant).
     * **Live Metrics Bar (`tabular-nums`):** Total Room Rate, Live Per-Person Split (flashes emerald with `"Rate dropped!"` badge when someone joins!), Total Settled to Host (CKB + USD), Settled Ticks Count.
     * **Live Money-Flow Visualizer (`FlowVisualizer.tsx`):** SVG/CSS node graph with animated emerald/cyan pulses traveling from active Participant nodes to the Host node on every `tick_settled` event.
     * **Participants Panel (`ParticipantList.tsx`):** Wallet badge (`CKB Wallet` / `Guest Node` / `BYON`), status pill (`Streaming`, `Grace Warning`, `Left`), time present, individual spend, and Host **Kick** button.
     * **Host Split Toggle** (`PATCH /api/rooms/:id/settings`) + **Gated Resource Box** (for `universal` rooms).
```
**Verification Gate:** Opening a `shared_ai` or `universal` room in 3 browser tabs shows live pulses every 5s, live per-person rate dropping as tabs join, and instant rebalance when a tab leaves.

---

## Phase 17: Instant Bill Split Room UI (`roomType === 'instant_split'`)
**Goal:** Build the crisp, consumer-friendly Instant Bill Split experience for restaurants, concerts, events, and shared subscriptions.

### Prompt
```text
Read docs/memory.md and docs/prd.md (FR-3).
Execute Phase 17 of LiveSplit:
1. Create apps/web/src/components/InstantSplitPanel.tsx rendered inside `/room/[id]` when `room.roomType === 'instant_split'`:
   - Large, crystal-clear **Bill Progress Card**: Total Bill (`CKB` + `USD`), Exact Share per Person (`CKB` + `USD`), animated emerald progress bar (`2 / 3 Shares Settled — 200.00 / 300.00 CKB`).
   - For an unpaid Participant: prominent **Pay My Share Instantly (~230ms • 0 Fee)** button calling `POST /api/rooms/:id/pay-instant` with live spinner → instant green **Paid ✓** celebration card showing settlement latency (`233ms`) and truncated `payment_hash`.
   - For the Host: live checklist of who has paid (with real Fiber `payment_hash` badge + latency), **Copy Share Link** button, and **End / View Unified Receipt** button.
   - When the final share settles (`completed === true`), automatically display a celebratory **"Bill 100% Settled on Fiber!"** banner with a 1-click button to `/receipt/[id]`.
```
**Verification Gate:** Creating a restaurant/concert bill split and paying from 2 browser tabs updates the progress bar in real time via WebSockets, settles in ~230ms per tab on real Fiber testnet, and links to the unified receipt.

---

## Phase 18: Live Fiber Transaction Feed & Gated Shared AI Room Panel
**Goal:** Make every real Fiber testnet transaction visually undeniable and integrate the live payment-gated Shared AI Room workspace.

### Prompt
```text
Read docs/memory.md and docs/prd.md (FR-5, FR-6).
Execute Phase 18 of LiveSplit:
1. Create apps/web/src/components/FiberLedger.tsx:
   - Real-time scrolling feed of settled Fiber payments (`tick_settled` events) for all 3 room modes.
   - Each row shows: tick #, timestamp, payer name, amount (`CKB` + `USD`), latency (`ms`), truncated `payment_hash`, and emerald `Settled` badge.
   - Clicking any row expands full `invoice_address`, `payment_hash`, and `payment_preimage` with 1-click Copy buttons.
2. Create apps/web/src/components/SharedAiPanel.tsx (rendered prominently in `shared_ai` rooms):
   - Real-time collaborative AI chat synced across all room participants via WS `ai_message` events.
   - Prompt input calling `POST /api/rooms/:id/ai` with `x-session-token` or `x-host-token`.
   - **Instant Lock State:** When a participant clicks Leave, disconnects, or receives HTTP `402`, immediately disable input and display a sleek lock overlay: *"Fiber payment stream stopped — Shared AI access locked. Rejoin to continue."*
```
**Verification Gate:** In a `shared_ai` room, active paying participants get live AI answers visible to all tabs, see real `payment_hash` + `preimage` ticks every 5s, and get locked out the exact second they click Leave.

---

## Phase 19: Cryptographically Verifiable Receipts Page (`/receipt/[id]`)
**Goal:** Build the session/bill summary and trustless browser-verified Fiber receipt page.

### Prompt
```text
Read docs/memory.md and docs/prd.md (FR-8).
Execute Phase 19 of LiveSplit:
1. Build apps/web/src/app/receipt/[id]/page.tsx fetching `GET /api/receipts/:id` (with optional `?participant=<id>` highlight):
   - Works cleanly for BOTH live streaming sessions (`shared_ai`, `universal`) AND `instant_split` group bills.
   - Header: Room title, room mode badge, session ID, start/end timestamps, duration, total CKB & USD settled, total Fiber payments settled.
   - Participant Breakdown Table: name, wallet mode/address, duration (or instant settlement time), total CKB & USD paid, settled count.
   - **Cryptographic Proof Ledger:** Expandable table of every real Fiber payment (`invoice_address`, `payment_hash`, `payment_preimage`, amount, latency, timestamp).
   - **Browser-Side SHA-256 Verifier (`lib/verifyPreimage.ts`):** Uses `window.crypto.subtle.digest('SHA-256', preimageBytes)` to verify every payment independently in the browser and display `N / N Fiber Payments Cryptographically Verified ✓`.
   - Action Buttons: **Download JSON Receipt**, **Print / Save PDF** (clean print CSS), and **Copy Shareable Receipt Link**.
2. Wire Participant Leave, Instant Bill Completion, and Host End Session flows to navigate/link cleanly to `/receipt/[id]`.
```
**Verification Gate:** Browser WebCrypto verifies `N / N` real Fiber payments (`SHA-256(preimage) === payment_hash ✓`) for both a streaming session and an instant bill split, and JSON download + Print PDF work cleanly.

---

## Phase 20: VPS Provisioning, Fresh Keys & Testnet Funding
**Goal:** Provision the public Linux VPS with brand-new production keys and a strong `FIBER_SECRET_KEY_PASSWORD` (NEVER reusing local `.env` password!).

### Prompt
```text
Read docs/memory.md (Rule 10: VPS Fresh Keys Reminder) and infra/README.md.
Execute Phase 20 of LiveSplit:
1. Write a clear VPS bootstrap checklist in infra/DEPLOY.md covering:
   - Installing Docker & Docker Compose on Ubuntu 22.04/24.04 + firewall (`ufw allow 22,80,443/tcp`, blocking 8227 externally).
   - Cloning repo onto the VPS.
   - Generating a brand-new strong random `FIBER_SECRET_KEY_PASSWORD` in the VPS `.env` (DO NOT reuse local `change_me_strong_password` and DO NOT copy local `infra/fiber-data/`).
   - Running `bash infra/scripts/init-keys.sh` on the VPS to generate 6 fresh CKB testnet keys.
   - Booting the 6 Fiber nodes, running `npm run fiber:addresses`, funding all 6 fresh VPS addresses from https://faucet.nervos.org/, and running `npm run fiber:open-channels` + `npm run fiber:health` + `npm run fiber:smoke-test`.
```
**Verification Gate:** On the public VPS, `npm run fiber:health` shows `6/6` nodes online and `5/5` `ChannelReady`, and `npm run fiber:smoke-test` prints `VERIFIED: SHA256(preimage) === payment_hash` using fresh VPS keys.

---

## Phase 21: Production VPS Stack (Docker Compose + Caddy HTTPS/WSS + Rebalance Cron)
**Goal:** Deploy the backend API, WebSocket server, SQLite volume, and 6 Fiber nodes behind Caddy automatic HTTPS/WSS with zero exposed RPC ports.

### Prompt
```text
Read docs/memory.md and docs/architecture.md (Section 7).
Execute Phase 21 of LiveSplit:
1. Create apps/server/Dockerfile (multi-stage Node 24 Alpine build compiling `packages/shared` and `apps/server` — uses built-in `node:sqlite`, zero C++ build tools needed!).
2. Create infra/Caddyfile terminating automatic Let's Encrypt TLS for `api.livesplit.<domain>` and reverse-proxying HTTP + WebSockets to `server:4000`.
3. Create infra/docker-compose.prod.yml combining:
   - `fnn-host` + `fnn-pool-1..5` on static `fiber-net` (`172.28.0.10`..`15`, NO host port bindings for RPC `8227` — strictly private!)
   - `server` (mounts `./server-data:/app/data`, connects to `http://172.28.0.10:8227` and `172.28.0.11..15:8227` over `fiber-net`)
   - `caddy` (binds `80:80` and `443:443`)
4. Document the 30-minute crontab entry on the VPS running `npm run fiber:rebalance` so pool channels stay infinitely liquid from `fnn-host` over L2.
```
**Verification Gate:** `https://api.livesplit.<domain>/api/health` returns `5/5` healthy Fiber testnet channels over HTTPS, and external access to VPS port `8227` is completely blocked.

---

## Phase 22: Vercel Production Frontend Deployment
**Goal:** Deploy the Next.js frontend to Vercel wired to the live VPS HTTPS/WSS backend.

### Prompt
```text
Read docs/architecture.md (Section 7).
Execute Phase 22 of LiveSplit:
1. Configure apps/web for clean Vercel monorepo deployment (`vercel.json` if needed, verifying `@livesplit/shared` transpiles cleanly in `next.config.ts`).
2. Set production Vercel environment variables:
   - `NEXT_PUBLIC_API_URL=https://api.livesplit.<domain>`
   - `NEXT_PUBLIC_WS_URL=wss://api.livesplit.<domain>/ws`
   - `NEXT_PUBLIC_CKB_USD_RATE=0.01`
3. Update `FRONTEND_ORIGIN` on the VPS `.env` to the exact Vercel production URL and restart `server`.
4. Verify live HTTPS + WSS connection from the public Vercel URL to the VPS backend.
```
**Verification Gate:** Opening the public Vercel URL shows live `5/5` Fiber testnet channels in the Navbar and Landing Page telemetry card with zero CORS or mixed-content errors.

---

## Phase 23: Full End-to-End Live Testnet Stress Test (All 3 Modes)
**Goal:** Battle-test every single flow on the live public URL so nothing can fail when judges test it.

### Prompt
```text
Read docs/prd.md and docs/TODO.md.
Execute Phase 23 of LiveSplit:
Execute and verify all 7 live production scenarios on the public Vercel URL:
1. **Shared AI Room (`60 CKB/min`, Include Host = ON):** 3 participants join (mix of CKB CCC wallet + 1-Click Guest), confirm rate drops live (`30` → `20` → `15 CKB/min`) across real 5s Fiber ticks.
2. **AI Gating:** Active paying participants send prompts and see live synced responses.
3. **Abrupt Tab Close:** Close 1 tab abruptly → confirm HeartbeatMonitor auto-removes within ~10s and remaining tabs rebalance on the next tick.
4. **Instant Leave & Lock:** Click Leave on Tab 2 → confirm immediate billing stop, Shared AI input locks instantly, and personal receipt verifies 100% of ticks via browser SHA-256.
5. **Host End Session:** Confirm all pool slots release cleanly (`/api/health` shows `5/5` available).
6. **Instant Bill Split (`300 CKB` Dinner for 3):** 2 friends join and click **Pay My Share Instantly** → confirm ~230ms real Fiber settlement, live `2/2` completion, immediate slot release, and unified SHA-256 receipt.
7. **Mobile Responsiveness:** Check landing, create, room, and receipt pages at `375px`, `768px`, and `1440px`.
Fix any bugs discovered.
```
**Verification Gate:** All 7 live production scenarios pass with zero console errors and `5/5` pool slots cleanly released afterward.

---

## Phase 24: "How It Works" Modal & Final UX Polish
**Goal:** Add the final 10% consumer-grade polish that separates 1st place from 2nd place — keeping the product UI 100% real-product focused (zero judge mode / zero hackathon jargon).

### Prompt
```text
Read docs/prd.md (Section 5) and docs/memory.md.
Execute Phase 24 of LiveSplit:
1. Add a sleek user-facing **"How It Works"** modal/drawer accessible from the Navbar & Landing Page explaining:
   - Real-time 5-second Fiber Network (`Fibt`) streaming and ~230ms zero-fee Instant Bill Splits
   - How CKB CCC Wallet Connect, instant testnet pool channels, and optional BYON Fiber nodes work
   - Browser-side `SHA-256(preimage) === payment_hash` cryptographic receipt verification
   (No "judge mode", no "demo mode", and no hackathon wording inside the app UI.)
2. Polish all micro-interactions: toast notifications (copy link, wallet connected, rate dropped savings, grace warning, payment settled), loading skeletons, and friendly error states when all 5 pool slots are busy or password is wrong.
```
**Verification Gate:** UI feels like a flagship Linear/Stripe fintech product with zero rough edges.

---

## Phase 25: High-Impact 3–5 Minute Demo Video Production
**Goal:** Script, rehearse, and record a crisp, VC-ready 3–5 minute video showcasing LiveSplit's real Fiber magic.

### Prompt
```text
Read docs/project-plan.md (Section 4) and docs/prd.md (Section 7).
Execute Phase 25 of LiveSplit:
1. Write a tight shot-by-shot recording script & cue sheet in docs/demo-video-script.md (target runtime: 3m 45s – 4m 30s):
   - 0:00–0:35: Hook — why group pay-per-use & instant splits are broken on Stripe/L1 and why Fiber Network unlocks 5-second streaming + ~230ms zero-fee splits.
   - 0:35–1:15: Create a **Shared AI Room** (`60 CKB/min`, Include Host = ON) and copy invite link.
   - 1:15–2:25: Live 3-tab split-screen — connect CKB wallet (CCC) + 1-click guest wallet, watch real Fiber `Fibt` ticks settle every 5s with emerald pulses, prompt the Shared AI, join another tab and zoom in on everyone's per-minute cost dropping live.
   - 2:25–3:00: Instant Leave — click Leave on Tab 2, show billing stop + Shared AI locking immediately + remaining tab rebalancing live.
   - 3:00–3:35: Quick **Instant Bill Split** showcase — split a `300 CKB` restaurant/concert bill among 3 friends, settle in ~230ms with 0 fee.
   - 3:35–4:05: Cryptographic Proof — open Receipt page, expand real Fiber `invoice`, `payment_hash`, and `payment_preimage`, highlight `SHA-256 Verified ✓`.
   - 4:05–4:30: VC & Market Story — viral cost-reduction loop, AI compute wedge, everyday group splits, UDT stablecoins & embeddable LiveSplit SDK roadmap.
2. Include a pre-recording checklist (1080p capture, clean browser profile, verified channel balances, audio check).
```
**Verification Gate:** Demo video is recorded, reviewed, under 5 minutes, crisp audio/visuals, and unmistakably proves 100% live Fiber testnet payments.

---

## Phase 26: 1st-Place CKBoost Submission, Repo Polish & Final Launch
**Goal:** Deliver a comprehensive, VC-grade CKBoost submission and spotless repository well before the hard deadline.

### Prompt
```text
Read docs/prd.md, docs/architecture.md, docs/project-plan.md, and docs/memory.md.
Execute Phase 26 of LiveSplit:
1. Write a polished, judge-ready root README.md including:
   - Live Public URL & Demo Video link
   - Clear statement: "100% Live Fiber Network Testnet (Fibt) — Zero Mocks"
   - Architecture diagram (Mermaid) & exact Fiber JSON-RPC integration details
   - 30-Second Judge Quick-Test Guide (testing both Shared AI 5s streaming and Instant Bill Split)
   - Local & VPS Docker setup instructions
2. Draft docs/ckboost-submission.md containing every required CKBoost deliverable ready to copy-paste (tailored for MDI Venture & BRI Venture advisors):
   - Project Summary
   - Target Audience, Concrete Market Research, Product-Market Fit & User Acquisition Strategy
   - Team Name & Members (Solo)
   - Hosted Product Interface URL & Video Demonstration URL
   - Technical Breakdown (6-node Fiber cluster, `new_invoice` -> `send_payment` 5s loop + ~230ms instant split, CKB CCC bridge, SHA-256 receipt verification, explicit confirmation of zero mocks)
   - Future Roadmap & Go-to-Market Strategy (UDT stablecoins, P2P splits, embeddable LiveSplit SDK, monetization)
   - AI Tooling Allowance Claim (up to $20, if applicable)
3. Verify private GitHub repository access is ready for judges, run one final live smoke test on the public URL, and update docs/TODO.md to 100% complete.
```
**Verification Gate:** CKBoost submission is live, judge repo access is granted, public URL streams real Fiber testnet payments cleanly, and submission is completed at least 4–6 hours before **Friday, 18 December 2026, 23:59 UTC**.
