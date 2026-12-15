# LiveSplit – Fiber Product Hackathon Plan

**Project Name:** LiveSplit  
**Hackathon:** Show Me the Use Case: Fiber Network Product Hackathon  
**Builder:** Solo  
**Target Prize:** 1st Place ($6,500)  
**Deadline:** Friday 18 December 2026, 23:59 UTC  
**Platform:** CKBoost  

---

## 1. Executive Summary

**LiveSplit** is a user-facing product that enables **real-time, multi-party collaborative pay-per-use sessions** powered by **Fiber Network** (100% live Fiber testnet — zero mocks or simulated modes).

A Host creates a temporary shared session with a per-minute cost. Multiple participants connect their CKB wallet (or join in 1 click via a pre-funded testnet wallet) and continuously stream real Fiber testnet micropayments every 5 seconds. The system automatically splits the room cost equally in real time as people join or leave. Access to the shared resource—including a built-in live **Shared AI Room**—remains unlocked only while a participant's Fiber stream is active. When someone leaves, their payments stop immediately, access locks, and everyone receives a cryptographically verifiable receipt.

**Core Value Proposition:**  
Fiber makes continuous, low-cost off-chain micropayments practical. LiveSplit turns that capability into a clean, social, consumer-grade product that solves real group cost-sharing problems traditional payment rails cannot handle.

---

## 2. Problem Statement

- Post-hoc bill splitting is awkward, manual, and often unfair.
- Subscriptions force people to pay for full billing cycles even when they only need 15 minutes.
- Traditional payment rails (cards, bank transfers, L1 blockchains) cannot stream sub-cent payments every few seconds.
- Existing Fiber demos are mostly 1-to-1; groups need multi-party live cost sharing.

**Real pain:** Groups want to share the cost of a metered resource (AI compute, paid tools, study/work rooms) fairly, transparently, and strictly while present.

---

## 3. Solution: LiveSplit (Locked MVP Spec)

### Must-Have Features (100% Live Testnet — Zero Mocks)

1. **Session Creation & Shareable Links (3 Modes)**
   - Host creates a room in one of three modes:
     - **Shared AI Room (Live 5s Stream):** Real-time 5-second Fiber streaming + collaborative AI workspace unlocked only while paying.
     - **Universal Live Stream (Live 5s Stream):** Real-time 5-second Fiber streaming for any metered resource (tutoring, coworking, gaming lobby, paid tool) with gated Resource URL/notes.
     - **Instant Bill Split (One-Time ~230ms Settlement):** Group splits a one-time total bill (restaurant dinner, concert tickets, event, shared gym/tool subscription) equally — each participant pays their exact share in one instant zero-fee Fiber payment with a unified cryptographic receipt.
   - Toggle: **"Include Host in split"** (`OFF` = Host is provider/merchant, participants split 100%; `ON` = Host shares the bill too).
   - Generates an instant shareable join link.

2. **Frictionless Real-Testnet Onboarding & Wallet Connect**
   - **Connect Wallet** button via CKB's official **CCC (`@ckb-ccc/connector-react`)** supporting JoyID, MetaMask, OKX, etc., bridged to a real hosted Fiber testnet channel bound to the user's identity.
   - **1-Click Guest Testnet Wallet** from a hosted pool of pre-funded Fiber testnet wallets with open channels so judges and new visitors can stream real Fiber payments immediately without waiting for L1 channel confirmations.
   - **Optional Bring Your Own Node (BYON):** Power users can connect their own Fiber node RPC endpoint.

3. **Real-Time Fiber Micropayment Streaming**
   - **Invoice-per-tick every 5 seconds:** Host Fiber node generates a real Fiber testnet invoice (`new_invoice`) for each active participant's exact live share; Participant Fiber node pays it immediately (`send_payment`).
   - **Asset:** Native **testnet CKB** over real Fiber channels, displayed alongside a **USD equivalent** in the UI for intuitive pricing.
   - **Live Equal Split Formula:**  
     `divisor = activeParticipants + (includeHostInSplit ? 1 : 0)`  
     `participantRatePerMin = totalRoomRatePerMin / divisor`  
     `tickAmount = participantRatePerMin / 12` (every 5 seconds).
   - When someone joins, everyone's per-minute rate drops live on the next tick; when someone leaves, billing stops immediately and the remaining group rebalances.

4. **Interactive Gated Experience (Universal + Shared AI Room)**
   - **Universal Room:** Unlocks gated resource link/access instructions while your Fiber stream is active.
   - **Built-in Live Shared AI Room:** A real collaborative AI prompt/chat workspace right beside the payment stream that **only accepts prompts while your live Fiber testnet payments are streaming** and locks instantly when you leave or stop paying.

5. **Disconnect & Payment Failure Handling**
   - **Heartbeat + 1-tick grace:** Browser sends periodic heartbeats over WebSocket.
   - If a participant is offline for `> 10s` (e.g., closed tab / dropped network) **or** fails `2` consecutive Fiber tick payments, they are automatically removed, billing halts immediately, resource access locks, and remaining participants rebalance on the next tick.

6. **Real-Time Dashboard & Verifiable Receipts**
   - **Visual Identity:** Sleek Dark Fintech Studio (Linear/Stripe-inspired dark UI, emerald/cyan live money-flow pulses, crisp tabular numerals).
   - Live dashboard showing money flowing in real time, active participants, current split per minute, individual totals, and live Fiber transaction feed.
   - **Session End / Leave Receipts:** Live verifiable ledger + downloadable/shareable receipt displaying total time present, total CKB/USD paid, average rate, and an expandable list of every real Fiber `invoice`, `payment_hash`, and `preimage` settled.

### Explicitly Out of Scope for MVP
- True peer-to-peer multi-party redistribution (host-centric only for MVP)
- Usage-based / weighted splitting (equal split only)
- Autonomous AI agent wallets
- Native mobile app
- Testnet UDT/stablecoin channels (architecture is UDT-ready; MVP streams native testnet CKB)

---

## 4. Target Audience & Use Cases

- **Developers & AI users** sharing expensive LLM/GPU compute sessions (5s live stream)
- **Students & remote workers** splitting study rooms, live tutoring, coworking passes, or paid research tools (5s live stream)
- **Friends & event groups** splitting restaurant bills, concert tickets, group events, or shared gym/club subscriptions in one ~230ms zero-fee Fiber settlement (Instant Bill Split)
- **Creators & gamers** collaborating on paid tools or private hosted lobbies

**Primary Demo Showcase:** Lead with **Shared AI Compute Room** (live 5-second Fiber streaming, dynamic split drop as friends join, instant lock on Leave) + quick showcase of **Instant Bill Split** (splitting a restaurant/concert bill in ~230ms with zero fees).

---

## 5. Product-Market Fit & Go-to-Market

- **Why Fiber Wins Here:** Sub-second off-chain settlement + negligible fees enable 5-second metered billing that Stripe/PayPal/L1 chains cannot touch.
- **Built-in Viral Loop:** Every session is shared via a join link; joining lowers everyone else's per-minute cost, creating a natural financial incentive to invite friends/teammates.
- **Wedge Vertical:** Start with **AI compute & developer collaboration rooms** (high willingness to pay, crypto-curious early adopters, clear per-minute metering).
- **Future Monetization:** Small protocol/platform fee (e.g., 1–2% on settled volume), custom branded rooms for SaaS/AI providers, and Fiber LSP liquidity routing fees.

---

## 6. Technical Architecture

### Stack
- **Frontend:** Next.js (App Router) + React + Tailwind CSS (hosted on Vercel)
- **Wallet Integration:** `@ckb-ccc/connector-react` (CKB CCC for JoyID, MetaMask, OKX, etc.)
- **Backend:** Node.js + TypeScript (REST API + WebSockets for live room state, heartbeats, and payment ticks)
- **Database:** SQLite (persistent session, participant, and per-tick Fiber receipt ledger)
- **Fiber Layer:** Real Fiber Network testnet nodes (Host node + pre-funded Participant node pool with open CKB testnet channels) communicating via Fiber JSON-RPC
- **Hosting / Infra:** Single VPS (DigitalOcean / Hetzner / Vultr / AWS EC2) running **Docker Compose** (Fiber testnet node cluster + Node.js/TS API & WebSocket server + SQLite + Caddy HTTPS)

### Core Payment & State Flow
1. **Create Room:** Host creates room via REST API → persisted in SQLite → shareable `/room/[id]` URL generated.
2. **Join Room:** Participant connects CKB wallet via CCC (or clicks 1-Click Guest Testnet Wallet, or connects Own Fiber Node RPC) → assigned an active Fiber testnet channel slot → joins WebSocket room.
3. **5-Second Billing Loop (Server Tick Engine):**
   - Calculates active participant count & live split (`divisor = active + (includeHost ? 1 : 0)`).
   - For each active participant: calls `new_invoice` on Host Fiber node → calls `send_payment` on Participant Fiber node.
   - Records `invoice`, `payment_hash`, `preimage`, `amount_ckb`, `status`, and `timestamp` in SQLite.
   - Broadcasts updated balances, live flow pulse, and ledger entry over WebSockets to all connected clients.
4. **Access Gating:** Shared AI Room endpoint checks that the caller has an active `paying` status with a settled recent tick before forwarding prompts to the AI provider.
5. **Leave / Auto-Remove / End Session:**
   - Participant clicks Leave, misses heartbeat for `> 10s`, or fails `2` consecutive ticks → marked `left`, billing stops immediately, Shared AI access locks, remaining group rebalances on next tick.
   - Shareable `/receipt/[sessionId]` and JSON/printable receipt expose all settled Fiber `payment_hash` and `preimage` records.

---

## 7. Official Judging Criteria Alignment

| Criterion | How LiveSplit Excels |
|---|---|
| **Functional completeness** | End-to-end working product on real Fiber testnet — zero mocks, live gated Shared AI Room, verifiable receipts. |
| **User flow and experience** | Sleek Dark Fintech Studio UI, 1-click guest or CKB CCC wallet join, instant visual money flow. |
| **Relevance to Fiber & CKB** | 5-second multi-party micropayments are impossible on traditional rails or L1; showcases Fiber's core strength + CKB CCC wallet. |
| **Technical soundness** | Real Fiber JSON-RPC invoice/payment loop, heartbeat + grace period, SQLite cryptographic receipt ledger, Dockerized VPS cluster. |
| **User friendliness** | Zero L1 channel wait for visitors (pre-funded testnet pool), dual CKB + USD pricing display, clear live split math. |
| **Market viability** | Clear wedge (Shared AI compute), viral link-sharing loop (more participants = cheaper per person), realistic fee model for VC advisors. |
| **Documentation quality** | Clear technical breakdown, Fiber integration diagram, setup guide, and transparent architecture notes. |
| **Practical usefulness** | Solves a real everyday pain for groups sharing metered AI/tools/rooms. |
| **Potential for further development** | Clean path to UDT stablecoins, P2P redistribution, usage-based splits, and AI agent wallets. |

---

## 8. Deliverables Checklist (CKBoost Submission)

- [ ] **Hosted public product interface** (live URL streaming real Fiber testnet payments)
- [ ] **Video demonstration (3–5 min)** showing real multi-user Fiber payments, live split rebalancing, Shared AI gating, instant leave, and verifiable receipts
- [ ] **Project summary**
- [ ] **Target audience, market research, PMF & user acquisition strategy**
- [ ] **Team name and members** (Solo)
- [ ] **Technical breakdown** (including clear explanation of Fiber integration & what is 100% live)
- [ ] **Future roadmap & go-to-market strategy**
- [ ] **Private code access for judges**
- [ ] **AI tooling allowance claim** (up to $20, if applicable)

---

## 9. Timeline (Solo – Remaining ~6 Days)

- **Day 1 (Dec 12–13):** Provision VPS, spin up Dockerized Fiber testnet node cluster, fund nodes via Pudge Faucet, open & verify real CKB testnet channels (`new_invoice` → `send_payment` smoke test). Scaffold monorepo (`web` Next.js + `server` Node/TS).
- **Day 2 (Dec 13–14):** Backend REST + WebSocket server, SQLite schema, session create/join/leave, CKB CCC Connect Wallet + 1-Click Guest Testnet Wallet pool + BYON RPC option.
- **Day 3 (Dec 14–15):** 5-second Fiber invoice/payment tick engine, live fair-split math (with Host toggle), heartbeat + 1-tick grace disconnect handling, cryptographic receipt ledger.
- **Day 4 (Dec 15–16):** Sleek Dark Fintech Studio dashboard (live flow animations, participant cards, live split & CKB/USD counters), live gated **Shared AI Room** workspace, and verifiable receipts page.
- **Day 5 (Dec 16–17):** Deploy full stack (VPS + Caddy HTTPS + Vercel), end-to-end multi-user live testnet stress testing, edge-case hardening, responsive polish.
- **Day 6 (Dec 17–18):** Record polished 3–5 min demo video, write VC-ready CKBoost submission (PMF, GTM, technical breakdown), grant judge repo access, final verification before **18 Dec 23:59 UTC**.

---

## 10. Risks, Gaps & Mitigations

1. **No shared public Fiber LSP (hackathon rule)** → Self-host a Dockerized Fiber testnet node cluster on our VPS with pre-opened, pre-funded CKB channels.
2. **Wallet / L1 channel onboarding friction** → Combine real CKB CCC Connect Wallet with a hosted Fiber testnet node bridge + 1-Click Guest Testnet Wallet so anyone can stream in seconds.
3. **Testnet channel liquidity depletion** → Pre-fund generous testnet CKB from Pudge Faucet, keep per-tick CKB amounts sensible, and add an automated channel-rebalance / pool-recycle script on the VPS.
4. **Unexpected disconnects / tab closes** → WebSocket heartbeat + 1-tick grace (`> 10s` offline or `2` failed ticks = auto-remove & instant rebalance).
5. **Multi-party routing complexity** → Host-centric payment model (all participants stream directly to the Host node) keeps MVP rock-solid.
6. **Scope creep in 6 days** → Strict adherence to locked MVP; no UDT channels, no P2P redistribution, no mobile app until post-hackathon.

---

## 11. Future Roadmap

- **Hybrid Traditional Bank + Blockchain Wallet Interoperability:** Link traditional bank accounts, debit/virtual cards (Stripe, Paystack, Open Banking / ACH / SEPA / instant local rails), and Apple Pay / Google Pay side-by-side with CKB wallets so users can mutually fund, transfer from their bank, pay into live rooms, split bills, and withdraw payouts to either a traditional bank account or a blockchain wallet seamlessly
- Native Fiber **UDT / stablecoin** streaming (e.g., USDI) for zero price volatility
- **Browser / WASM Fiber light nodes** + self-custodial LSP onboarding
- **True peer-to-peer multi-party redistribution** (hostless splits)
- **Usage-based / weighted splitting** (e.g., per-token AI billing)
- **AI agent wallets** autonomously paying into shared compute/tool rooms
- **Embeddable LiveSplit SDK / Widget** for any SaaS or AI app to add group pay-per-use in 5 lines of code

---

## 12. Hackathon Resources (Official & Useful)

### Official Hackathon
- Main Announcement: https://talk.nervos.org/t/show-me-the-use-case-fiber-network-product-hackathon-announcement/11371
- Registration (CKBoost): https://ckboost.netlify.app/campaign/0x279c0e333974713deec12ddb210bb787ae07ae54b884cbc141d26fe9f03ca450
- Submission Deadline: Friday 18 December 2026, 23:59 UTC
- Prize Pool: $20,000 (1st = $6,500 | 2nd = $4,000 | 3rd = $3,000 | 4th = $2,000 | 5th = $1,000 | Best Team = $1,000 | 5× $500 Commendation)
- Testnet Faucet (Nervos Pudge): https://faucet.nervos.org/

### Fiber Official Documentation & Demos
- Fiber Docs Home: https://www.fiber.world/docs
- Interactive Tutorials: https://www.fiber.world/docs/build/interactive-tutorials
- Run a Fiber Node: https://www.fiber.world/docs/quick-start/run-a-node
- Toolchain Overview: https://www.fiber.world/docs/build/toolchain
- Multi-Hop Payments: https://www.fiber.world/docs/concept/routing/multi-hop
- Channel Lifecycle: https://www.fiber.world/docs/concept/channels/channel-lifecycle
- Fiber Showcase: https://www.fiber.world/showcase
- Fiber Hackathon Docs: https://github.com/RetricSu/fiber-hackathon-docs/tree/master
- Reference Demo — Charge as you go (EV charging): https://talk.nervos.org/t/charge-as-you-go-running-fiber-network-inside-an-ev-charging-scenario-fiber-network/
- Reference Demo — Fiber chat: https://talk.nervos.org/t/fiber-chat-a-decentralized-social-demo-based-on-fiber-network/

### Community & Support
- Build on CKB Telegram: https://t.me/+FpFa74ubID4xNzg0
- Nervos Talk & Fiber DevRel support

---

**Status:** Architecture, UX, and MVP scope fully locked • Zero mocks • Ready to build Day 1.
