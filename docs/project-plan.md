# LiveSplit — 6-Day Project Plan & 1st-Place Winning Strategy

**Project:** LiveSplit  
**Event:** Show Me the Use Case: Fiber Network Product Hackathon  
**Deadline:** Friday, 18 December 2026, 23:59 UTC  
**Goal:** 1st Place ($6,500) + VC Advisory Follow-Up (MDI Venture / BRI Venture)  
**Mode:** Solo Sprint (6 Days Remaining)  

---

## 1. Why This Plan Wins 1st Place

Most hackathon entries fall into one of two traps:
1. **Great tech, awful UX** (requires judges to install CLI nodes, claim faucet funds, and wait for L1 channels — judges bounce in 20 seconds).
2. **Pretty UI, mocked payments** (judges downgrade "Functional completeness" and "Relevance to Fiber").

**LiveSplit beats both traps:**
- **Zero Mocks:** Every single 5-second tick on the live public URL is a **real Fiber testnet (`Fibt`) invoice + payment** over open CKB testnet channels with verifiable `payment_hash` and `payment_preimage`.
- **Sub-30-Second Judge Flow:** Judges connect their CKB wallet via **CCC** or click **1-Click Guest Testnet Wallet**, join a **Shared AI Room**, watch real Fiber CKB flow every 5s, test live split reduction by opening another tab, watch AI access lock instantly on Leave, and verify the cryptographic receipt.
- **VC-Ready Story:** Sharp wedge (Shared AI compute rooms), viral cost-reduction invite loop, clear monetization path, and clean multi-asset/P2P roadmap.

---

## 2. Day-by-Day Execution Schedule

### Day 1 (Dec 12–13) — Infrastructure, Fiber Testnet Cluster & Monorepo Foundation
**Goal:** Real Fiber testnet payments working end-to-end (`new_invoice` → `send_payment`) before writing UI code.
- Provision VPS (Ubuntu + Docker + Docker Compose) and register/point domain for Caddy HTTPS.
- Clone/pull official `nervosnetwork/fiber` testnet config (`config/testnet/config.yml`).
- Spin up 6 Fiber testnet nodes (`fnn-host` + `fnn-pool-1..5`) via Docker Compose.
- Generate/import CKB testnet keys, claim testnet CKB from **Nervos Pudge Faucet** (`https://faucet.nervos.org/`), fund all 6 nodes.
- Connect `fnn-pool-1..5` to `fnn-host` and open real CKB testnet payment channels (`open_channel`), confirm `CHANNEL_READY`.
- Run smoke test: `new_invoice` on `fnn-host` → `send_payment` on `fnn-pool-1` → verify `Success` + `SHA256(preimage) === payment_hash`.
- Initialize monorepo (`packages/shared`, `apps/server`, `apps/web`).
- **Day 1 Exit Gate:** Live `curl`/script proves real Fiber testnet settlement in `< 1s` across all 5 pool channels.

### Day 2 (Dec 13–14) — Backend Core, SQLite, Node Pool & Wallet Connect
**Goal:** Full backend room lifecycle + CKB CCC Connect Wallet working end-to-end.
- Implement SQLite schema (WAL mode) for `rooms`, `participants`, `payment_ticks`, `ai_messages`.
- Build `FiberRpcClient` (TypeScript wrapper for `node_info`, `list_channels`, `new_invoice`, `send_payment`, `get_payment`).
- Build `NodePoolManager` (allocates/releases `fnn-pool-1..5`, supports BYON RPC, verifies live channel balances on boot).
- Build REST API (`/api/health`, `/api/rooms`, `/join`, `/leave`, `/settings`, `/kick`, `/end`, `/receipts/:id`).
- Build WebSocket server (`/ws`) with room subscriptions and 3-second heartbeat tracking.
- Build Next.js App Router shell with **Sleek Dark Fintech Studio** theme + `@ckb-ccc/connector-react` (`Providers.tsx` + `WalletConnect.tsx`).
- **Day 2 Exit Gate:** User can connect CKB wallet or 1-click guest, create a room, copy link, and join from a 2nd browser tab with live WS sync.

### Day 3 (Dec 14–15) — 5-Second Fiber Billing Engine, Split Math & Edge-Case Hardening
**Goal:** Real Fiber micropayments streaming every 5 seconds with live fair splitting and rock-solid failure handling.
- Implement `SplitCalculator` (`divisor = active + (includeHost ? 1 : 0)`, Shannons math, USD conversion, minimum floor).
- Implement `TickEngine` (single-flight 5s loop per active room, parallel `new_invoice` → `send_payment` → `get_payment` confirmation, SQLite persistence, WS `tick_settled` broadcast).
- Implement `HeartbeatMonitor` (`> 10s` offline auto-remove) and `1-tick grace` (`2` consecutive payment failures = auto-remove & rebalance).
- Add automated channel-balance health check + warning logs.
- **Day 3 Exit Gate:** 3 concurrent browser tabs stream real Fiber testnet payments every 5s; joining drops rate from 100% → 50% → 33%; closing a tab auto-stops billing within ~10s and rebalances remaining tabs.

### Day 4 (Dec 15–16) — Live Dashboard, Shared AI Room Gating & Verifiable Receipts
**Goal:** Complete, jaw-dropping consumer UX + real pay-per-use Shared AI Room + cryptographic receipts.
- Build **Live Money-Flow Visualizer** (animated emerald/cyan pulses from active participants to Host on every settled Fiber tick).
- Build live metrics bar (`tabular-nums`, CKB + USD equivalent, flashing green savings badge when new participants join).
- Build **Live Fiber Transaction Feed** (real-time ticking ledger with expandable `invoice`, `payment_hash`, `preimage`).
- Build **Live Shared AI Room** panel (`/api/rooms/:id/ai` with strict active-stream payment gating, live WS chat sync, instant lock overlay on leave/disconnect).
- Build **Verifiable Receipt Page** (`/receipt/[sessionId]`) with client-side WebCrypto `SHA-256(preimage) === payment_hash` verification badge, JSON download, and Print/PDF view.
- **Day 4 Exit Gate:** Complete user journey works seamlessly in local/staging environment.

### Day 5 (Dec 16–17) — Production Deployment, Stress Testing & UX Polish
**Goal:** Public HTTPS URL live, stable, responsive, and battle-tested.
- Deploy VPS stack (`fnn-host`, `fnn-pool-1..5`, `server`, `caddy` HTTPS/WSS) and Next.js frontend on Vercel.
- Run 30-minute multi-tab stress test on the public URL (5 concurrent participants joining, prompting AI, leaving, rejoining, ending room).
- Verify pool slot recycling, channel liquidity reserves, mobile responsiveness, empty/error states, and `/how-it-works` judge transparency drawer.
- Add rate limits (AI prompts & room creation) and verify zero exposed RPC ports (`8227` private only).
- **Day 5 Exit Gate:** Public URL is 100% live, fast, bug-free, and ready for judges.

### Day 6 (Dec 17–18) — Demo Video, CKBoost Submission & Final QA
**Goal:** 1st-place presentation, VC-grade writeup, and on-time submission (buffer ≥ 6 hours before 23:59 UTC).
- Record crisp **3–5 minute demo video** (see Section 4 script outline).
- Write complete **CKBoost submission**:
  - Project summary
  - Target audience, market research, PMF & user acquisition strategy
  - Technical breakdown & Fiber integration architecture (clearly confirming 100% live testnet, zero mocks)
  - Future roadmap & go-to-market strategy
  - AI tooling allowance claim (if applicable, up to $20)
- Grant private GitHub repo access to hackathon judges and polish `README.md`.
- Run final live smoke test on the public URL 2 hours before submitting.
- Submit on CKBoost well before **Friday 18 December 2026, 23:59 UTC**.

---

## 3. Risk Register & Contingencies

| Risk | Severity | Mitigation / Fallback |
|---|---|---|
| Pudge Faucet rate limits slow down funding 6 nodes | High | Claim early on Day 1 from multiple addresses/faucet cycles or ask CKB DevRel in Build on CKB Telegram for testnet CKB top-up. |
| Fiber channel open takes time or hits testnet sync lag | High | Start with `fnn-host` + 3 pool nodes first (`fnn-pool-1..3`), expand to 5 once verified. Use official `https://testnet.ckb.dev/rpc`. |
| Pool node runs low on local CKB balance during judging | Medium | Fund each pool channel generously (e.g., 5,000+ CKB), set default room rates to 12–60 CKB/min (1–5 CKB per 5s tick), and run a daily channel-rebalance script (`fnn-host` → `fnn-pool-N` reverse payment) to keep pool nodes topped up indefinitely! |
| LLM API key rate limit or outage during judging | Medium | Use a fast, reliable model (e.g., `gpt-4o-mini` or `gemini-2.5-flash`) with per-room rate limits and clean fallback error handling. |
| Scope creep delays deployment | High | Strictly enforce Out-of-Scope list; freeze new features at end of Day 4. |

*(Pro tip on liquidity: because `fnn-host` receives all payments from `fnn-pool-N`, a 10-line cron script can periodically push excess CKB back from `fnn-host` → `fnn-pool-N` over the exact same open Fiber channel—zero L1 transactions needed to keep channels infinitely liquid!)*

---

## 4. 3–5 Minute Demo Video Script Outline

1. **0:00–0:35 — The Hook & Problem:** Groups sharing AI compute, study tools, or paid rooms hate awkward bill splitting and fixed subscriptions. Traditional payment rails can't bill every 5 seconds. Enter **LiveSplit** on **Fiber Network**.
2. **0:35–1:15 — Create a Shared AI Room:** Host clicks Create Room, sets `60 CKB/min` (~USD equivalent), enables **Shared AI Room**, toggles "Include Host in split", and copies the shareable link.
3. **1:15–2:30 — Live Multi-Party Fiber Streaming (Split Screen — 2–3 Tabs):**
   - Participant 1 connects CKB wallet (CCC) / 1-click testnet wallet and joins. Real Fiber `Fibt` invoices settle every 5s — emerald pulses fly to Host, real `payment_hash` ticks appear in the ledger.
   - Participant 1 sends a prompt in the **Shared AI Room** — instant AI answer while streaming.
   - Participant 2 joins from Tab 3 → watch everyone's live rate **drop in real time** on the very next 5-second tick!
4. **2:30–3:15 — Instant Leave & Access Lock:** Participant 1 clicks **Leave** → billing stops immediately, Shared AI input locks instantly, Participant 2's split rebalances live.
5. **3:15–3:55 — Cryptographic Verification & Receipts:** Host ends session → show final summary & receipt page, expand Fiber proof ledger, highlight `SHA256(preimage) === payment_hash ✓` proving 100% real Fiber testnet settlement.
6. **3:55–4:30 — Market & Roadmap:** Viral link-sharing loop, AI compute wedge, UDT stablecoins, embeddable LiveSplit SDK, and why Fiber makes this possible.
