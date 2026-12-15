# LiveSplit — Product Requirements Document (PRD)

**Product:** LiveSplit  
**Version:** 1.0 (Hackathon MVP — Locked)  
**Hackathon:** Show Me the Use Case: Fiber Network Product Hackathon (CKBoost)  
**Target:** 1st Place ($6,500)  
**Deadline:** Friday, 18 December 2026, 23:59 UTC  
**Owner:** Solo Builder  

---

## 1. Vision & Executive Summary

**LiveSplit** is a real-time, multi-party pay-per-use web application built on **Nervos CKB's Fiber Network**. It lets any group spin up a shared metered session—such as a **Shared AI Compute Room**, paid collaborative tool session, study group, or gaming lobby—and automatically split the live cost equally among active participants through **5-second real Fiber testnet micropayment streams**.

- **100% Live Testnet — Zero Mocks:** Every 5-second payment tick generates a real Fiber testnet invoice (`Fibt`) and settles via `send_payment` over open CKB testnet channels, producing verifiable `payment_hash` and `payment_preimage` receipts.
- **Pay Only While Present:** Leaving a room halts billing immediately and locks access to the shared resource. Remaining participants rebalance automatically on the next 5-second tick.
- **Built-in Viral Loop:** Every additional person who joins lowers everyone else's per-minute cost in real time, creating a natural incentive to share room links.

---

## 2. Problem Statement & Market Opportunity

### Pain Points
1. **Awkward Post-Hoc Splitting:** Splitting shared costs (GPU hours, AI API keys, coworking/study rooms, paid subscriptions) after the fact requires chasing friends, spreadsheets, and manual transfers.
2. **Rigid Subscriptions:** Users pay full monthly rates for tools or compute they only use for 20 minutes.
3. **Payment Rail Limits:** Credit cards, PayPal, and L1 blockchains cannot settle sub-cent micropayments every 5 seconds due to minimum fees and confirmation latency.
4. **1-to-1 Tunnel Vision:** Most existing Fiber demos showcase 1-to-1 payments; groups need transparent, multi-party live cost sharing.

### Target Personas
1. **Primary (Hackathon Wedge) — AI Builders & Developers:** Groups co-working on expensive frontier LLMs or GPU compute rooms who want instant fair splitting per minute.
2. **Students & Remote Workers:** Study groups sharing paid research databases, tutoring rooms, or coworking sessions.
3. **Creators & Gamers:** Small teams sharing paid creative software sessions or private hosted game servers.
4. **Hackathon Judges & VC Advisors (MDI Venture / BRI Venture):** Evaluators who need to test real Fiber payments in under 30 seconds with zero friction and immediately see product-market fit.

---

## 3. Core Product Principles

1. **Zero Simulated Payments:** No fake timers or mock payment modes. Every tick on the hosted public URL executes a real Fiber testnet transaction.
2. **Sub-30-Second Onboarding:** Visitors can connect a real CKB testnet wallet via **CCC** (JoyID, MetaMask, OKX) or click **1-Click Guest Testnet Wallet** to start streaming immediately—zero L1 channel-opening wait.
3. **Radical Transparency:** Every participant sees the exact room rate, live divisor, their personal rate in **CKB + USD equivalent**, running spend, and every settled Fiber `payment_hash` + `preimage`.
4. **Tangible Pay-Per-Use Gating:** The built-in **Shared AI Room** proves real utility—prompts only execute while your Fiber payment stream is actively settling.

---

## 4. Functional Requirements (Locked MVP)

### FR-1: Landing Page & Navigation
- Clean, high-trust **Sleek Dark Fintech Studio** landing page explaining LiveSplit in 5 seconds.
- Live network telemetry badge showing connected Fiber testnet cluster status (Host node pubkey prefix, active open channels, testnet `Fibt` live indicator).
- Primary CTAs: **Create a LiveSplit Room** and **Join Room via Code/Link**.
- Global header with **Connect Wallet** button (`@ckb-ccc/connector-react`), connected address/wallet badge, or **1-Click Guest Testnet Wallet** selector.

### FR-2: Wallet & Identity Onboarding
Users must be able to identify and attach a real Fiber testnet channel in one of three ways:
1. **Connect CKB Wallet (CCC — Primary):** Opens CKB CCC modal (JoyID, MetaMask, OKX, etc.). Once connected, the user's CKB testnet address is bound to an available pre-funded hosted Fiber testnet channel slot so they can stream immediately.
2. **1-Click Guest Testnet Wallet (Zero-Friction Fallback):** Assigns an available pre-funded hosted Fiber testnet wallet slot with a real Fiber node pubkey and open channel—ideal for judges without a CKB wallet extension.
3. **Bring Your Own Fiber Node (BYON — Advanced):** Allows a user running their own Fiber testnet node with an open route to the Host node to enter their Fiber RPC URL (or manually pay invoices) to stream directly from their own node.

### FR-3: Create a Session (Host Flow)
Host fills a streamlined form:
- **Room Title** (required, e.g., `"GPT-4o / Claude Shared Dev Room"`).
- **Room Type (3 Modes):**
  - **Shared AI Room (`shared_ai`):** Live 5-second Fiber streaming + real collaborative AI chat workspace gated by active payments.
  - **Universal Live Stream (`universal`):** Live 5-second Fiber streaming + gated Resource URL / Access Notes unlocked while paying.
  - **Instant Bill Split (`instant_split`):** One-time instant group bill settlement for restaurants, concerts, events, or shared gym/tool subscriptions. Host enters **Total Bill** (`CKB` + USD equivalent) and **Number of People Splitting** (`targetPayers`, e.g., 3 friends at dinner) + **"Include Host in split"** toggle. Each participant joins and clicks **Pay My Share Instantly** → executes 1 real Fiber `new_invoice` → `send_payment` (~230ms, zero fee), updates the live progress bar (`2 / 3 Paid`), immediately releases the hosted pool slot for the next friend, and auto-completes the bill with a unified SHA-256 verifiable receipt once all shares are settled.
- **Total Room Rate per Minute** (in CKB, with live USD equivalent preview; presets like `12 CKB/min`, `30 CKB/min`, `60 CKB/min` so 5s ticks are clean numbers).
- **Include Host in Split** toggle (`ON` = Host shares the bill; `OFF` = Host is resource provider and participants split 100%).
- **Max Participants** (default `5`, capped by available hosted channel slots unless BYON).
- **Optional Password** (hashed/checked on join).
- **Optional Gated Resource Link / Access Notes** (visible only to actively paying participants).
- Submitting creates the room in SQLite, opens the Host dashboard, and provides a **1-click Copy Shareable Link** (`/room/[id]`).

### FR-4: Join Session & Live Fair-Split Engine
- Visiting `/room/[id]` displays room metadata (title, room type, total rate/min, current active participants, projected your-share/min if you join).
- If password-protected, prompts for password.
- User selects wallet mode (CKB CCC Wallet, 1-Click Guest Wallet, or BYON) and clicks **Join & Start Streaming**.
- **Fair-Split Calculation (executed every 5 seconds):**
  - `activeCount` = number of participants in `paying` state.
  - `divisor = activeCount + (room.includeHostInSplit ? 1 : 0)`.
  - If `activeCount === 0`, no invoices are issued (room sits idle waiting for participants).
  - `perMinuteShareCkb = room.ratePerMinCkb / divisor`.
  - `tickAmountCkb = perMinuteShareCkb / 12` (since 60s / 5s = 12 ticks per minute).
  - `tickAmountShannons = Math.round(tickAmountCkb * 1e8)` (converted to hex `0x...` for Fiber RPC).
- **Execution per tick:**
  - Host Fiber node calls `new_invoice` (`currency: "Fibt"`, `amount: hexShannons`, fresh 32-byte `payment_preimage`, `hash_algorithm: "sha256"`, `expiry: "0x3c"`).
  - Participant Fiber node calls `send_payment` with the returned `invoice_address`.
  - Backend verifies settlement (`Success`), writes the tick record (`invoice`, `payment_hash`, `preimage`, `amount_shannons`, `settled_at`) to SQLite, and broadcasts live state over WebSockets.

### FR-5: Real-Time Dashboard (Host & Participant Views)
- **Live Money-Flow Visualizer:** Animated emerald/cyan flow pulses moving from active Participant cards to the Host node whenever a 5-second Fiber tick settles.
- **Live Metrics Bar (Tabular Numerals):**
  - Elapsed Session Time (`MM:SS`)
  - Total Room Rate (`CKB/min` + `$USD/min`)
  - Your Current Split (`CKB/min` + `$USD/min`, dynamically flashing green when someone joins and lowers your cost!)
  - Total Settled to Host (`CKB` + `$USD`)
  - Settled Fiber Ticks Count
- **Participants Panel:** Avatar/name/wallet address, wallet type badge (`CKB Wallet` / `Guest Node` / `BYON`), live status (`Streaming`, `Grace Warning`, `Left`), time present, and individual total paid.
- **Live Fiber Transaction Feed:** Real-time scrolling feed of settled 5-second Fiber ticks showing participant, CKB amount, truncated `payment_hash`, and a checkmark badge (expandable to inspect full `invoice` and `preimage`).
- **Host Controls:** Copy Invite Link, Toggle "Include Host in Split" (takes effect on next tick), Kick Participant, and **End Session**.
- **Participant Controls:** **Leave Session** (instant stop).

### FR-6: Built-In Live Shared AI Room (Gated Resource)
- Available inside rooms created with type **Shared AI Room**.
- Displays a shared real-time prompt/chat feed visible to all active paying participants (and the Host).
- **Strict Payment Gating:**
  - When a participant submits a prompt, the backend verifies they are currently `paying` with a settled Fiber tick within the last 15 seconds (or are the Host).
  - If valid, the backend calls the configured LLM API (e.g., OpenAI / Gemini / OpenRouter via env key), streams/broadcasts the prompt and AI response to all room participants via WebSockets, and persists it in SQLite.
  - The moment a participant clicks **Leave**, disconnects (`> 10s`), or fails `2` consecutive Fiber payments, the AI input immediately locks with a banner: *"Stream stopped — rejoin to unlock Shared AI Room"*.

### FR-7: Disconnect, Tab Close & Failure Handling
- Client sends a WebSocket `heartbeat` every 3 seconds.
- **Offline Grace:** If no heartbeat is received for `> 10 seconds`, the server marks the participant `left (disconnected)`, stops issuing invoices for them immediately, releases their hosted wallet slot, locks their Shared AI access, and broadcasts the updated split to remaining participants.
- **Payment Failure Grace:** If a participant's Fiber `send_payment` fails once, status displays a subtle amber `Retry` warning (`1-tick grace`). If `2` consecutive ticks fail (e.g., insufficient channel balance or node unreachable), the server auto-removes them, stops billing, and rebalances the room on the next tick.

### FR-8: Instant Leave, Session End & Verifiable Receipts
- **Instant Leave:** Clicking **Leave Session** immediately stops future ticks for that participant, releases their wallet slot, and opens their personal **Session Receipt** (`/receipt/[sessionId]?participant=[participantId]`).
- **End Session (Host):** Ends the room for everyone, stops the 5-second tick engine, releases all hosted wallet slots, and transitions everyone to the **Final Session Summary & Receipt** page (`/receipt/[sessionId]`).
- **Verifiable Receipt Contents:**
  - Room title, session ID, start/end timestamps, total duration.
  - Summary table of all participants: wallet identity, duration present, average rate/min, total CKB & USD paid, ticks settled.
  - **Cryptographic Fiber Proof Ledger:** Expandable list of every real Fiber tick (`tick #`, timestamp, payer, amount in CKB/Shannons, `payment_hash`, `payment_preimage`, `invoice_address`) with 1-click Copy and local SHA-256 verification badge (`SHA256(preimage) === payment_hash ✓`).
  - **Export:** Download JSON receipt + Print / Save as PDF button + Shareable Receipt URL.

---

## 5. Non-Functional Requirements

- **Performance & Real-Time Feel:** WebSocket state updates delivered in `< 200ms` after Fiber settlement; 5-second tick engine must not drift or overlap concurrent ticks for the same participant.
- **Reliability:** Hosted Fiber testnet nodes run under Docker `restart: unless-stopped`; channel liquidity monitor warns if any pool node drops below minimum threshold; SQLite WAL mode enabled for concurrent reads/writes.
- **UX & Visual Quality:** Sleek Dark Fintech Studio theme (`#09090B` / `#111114` surfaces, emerald `#10B981` and cyan `#06B6D4` accents, `tabular-nums` on all live counters, responsive desktop & mobile layouts).
- **Security:** Fiber node RPC ports (`8227`) bound strictly to internal Docker network (`127.0.0.1` / private bridge) — never exposed publicly to the internet. Room passwords hashed with `scrypt`/`bcrypt`. Rate limiting on AI prompts and room creation.
- **Transparency for Judges:** Clear "Live on Fiber Testnet (`Fibt`)" indicator and a dedicated `/how-it-works` modal or footer drawer explaining the exact Fiber node topology and zero-mock architecture.

---

## 6. Out of Scope (Strictly Deferred Post-Hackathon)

- True peer-to-peer multi-party redistribution (hostless mesh splits)
- Usage-based / weighted splitting (e.g., per-token AI billing)
- Native testnet UDT / stablecoin channels (MVP streams native testnet CKB)
- Browser/WASM Fiber light nodes
- Autonomous AI agent wallets
- Native iOS/Android mobile apps

---

## 7. Success Metrics & Judging Alignment

- **Functional Completeness:** Multi-user live session works end-to-end on the public URL with 100% real Fiber testnet payments and verifiable `payment_hash` + `preimage` proofs.
- **Judge "Aha!" Moment (< 60 seconds):** A judge opens the public URL in two browser tabs, creates a Shared AI Room, joins from Tab 2, watches real Fiber CKB stream every 5s, sends an AI prompt, opens Tab 3 to watch everyone's per-minute cost drop live, clicks Leave in Tab 2 to watch access lock instantly, and verifies the cryptographic receipt.
- **VC Viability:** Clear market wedge (AI compute & group tools), viral link-sharing loop, and clean monetization roadmap presented in the CKBoost submission.
