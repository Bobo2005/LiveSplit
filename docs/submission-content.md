# LiveSplit - CKBoost Hackathon Submission Content

All form-ready sections for the **Show Me the Use Case: Fiber Network Product Hackathon** submission.

---

## 1. Project Overview

**What we are building**  
**LiveSplit** is a real-time, multi-party collaborative pay-per-use web application powered by **Fiber Network** (running 100% on live Fiber testnet with zero mocks). It turns Fiber's sub-second, low-fee off-chain micropayments into a consumer-grade way for groups to share the cost of metered resources, automatically splitting the bill live every 5 seconds as people join or leave, and gating access strictly to active payers.

**Who it is for**  
- **Developers & AI users** sharing expensive LLM, API, or GPU compute sessions
- **Students & remote teams** splitting study rooms, coworking passes, or paid research tools
- **Creators** collaborating inside paid design or media tools
- **Gamers & communities** sharing temporary hosted lobbies or pay-per-minute rooms

**What users will be able to do**  
- **Create & share metered rooms in seconds:** A host sets a room title, total per-minute rate (shown in both CKB and USD equivalent), participant limit, optional password, host-split toggle, and room mode (**Universal Resource** or built-in **Shared AI Room**), generating an instant shareable join link.
- **Join without channel-setup friction:** Participants connect their CKB wallet via **CKB CCC** (JoyID, MetaMask, OKX, etc.), jump in immediately with a **1-Click Guest Testnet Wallet** backed by pre-funded Fiber testnet channels, or connect their own Fiber node RPC (BYON).
- **Stream real Fiber micropayments with live cost rebalancing:** Every 5 seconds, the host node issues real Fiber testnet invoices and active participants settle them automatically. When someone joins, everyone's per-minute rate drops on the next tick; when someone leaves or disconnects, their billing stops immediately and the remaining group rebalances.
- **Use payment-gated shared resources:** Access to the shared link or the built-in **Shared AI Room** stays unlocked only while a participant's Fiber payment stream is active, locking automatically if they leave or fail payment.
- **Track live money flow & export cryptographic receipts:** View real-time participant balances, split rates, and transaction pulses on a live dashboard, then download or share a verifiable receipt containing total time, total CKB/USD paid, and every settled Fiber `invoice`, `payment_hash`, and `preimage`.

---

## 2. Problem or Pain Point

**The real-world problem**  
Groups frequently need to share paid, metered, or high-cost digital resources for short bursts of time (such as premium AI/LLM or GPU compute sessions, paid research/design tools, collaborative study rooms, or hosted gaming lobbies), yet there is **no clean way to split costs fairly in real time based on who is actually present**.

**How real, painful, frequent, and costly it is**  
- **Frequent:** Teams, students, developers, and creators collaborate in ad-hoc 15-to-90-minute sessions every day, where people constantly drop in late or leave early.
- **Costly:** Users are forced into rigid **$20 to $200+/month per-seat subscriptions** or prepaid credit packs even when they only need a shared resource for 20 minutes. A 4-person study or dev group paying for individual seats can easily waste hundreds of dollars a month on idle subscriptions.
- **Socially and operationally painful:** Whoever puts their credit card down becomes the reluctant bill collector, tracking who stayed for how long, absorbing unpaid shares, and chasing friends or teammates afterward for awkward small amounts (e.g., $1.40 or $3.25).

**How people deal with it today (and why it fails)**  
1. **One person pays and chases everyone later** via Venmo, Splitwise, or bank transfers: manual, error-prone, awkward, and unfair when people join late or leave early.
2. **Account sharing / password sharing:** breaks terms of service, creates security risks, and offers no automatic way to cut off access when someone stops contributing.
3. **Everyone buys their own full subscription:** massively overpaying for occasional or bursty group usage.
4. **Why existing payment rails cannot fix this:** Credit cards and payment processors (like Stripe or PayPal) charge ~2.9% + $0.30 per transaction, making sub-cent, per-minute, or 5-second streaming payments economically impossible. L1 blockchains suffer from confirmation latency and gas fees that similarly break real-time micro-billing. Meanwhile, most existing payment-channel demos only handle 1-to-1 streams, leaving multi-party live group splitting unsolved.

**LiveSplit** eliminates both subscription lock-in and post-hoc awkwardness by using **Fiber Network** to stream real sub-cent micropayments every 5 seconds, automatically rebalancing the split as people join or leave and gating access strictly to active payers.

---

## 3. Value Proposition

**LiveSplit lets any group share paid AI tools, compute, or digital rooms and pay only for the exact seconds they are present, with zero subscriptions, upfront deposits, or awkward bill-chasing afterward.** As more people join, everyone's cost automatically drops in real time, and when someone leaves, their billing stops instantly with a transparent receipt for every cent spent.

---

## 4. Target Audience

**Primary wedge (early adopters):**  
- **Indie developers, hackathon teams, and AI power users** collaborating on short, bursty sessions using expensive frontier LLMs, coding agents, or GPU compute.  
  *Their needs:* Instant pay-per-minute access without buying multiple $20 to $200/month seats, automatic cost-splitting as teammates drop in and out, and verifiable receipts for expense tracking.

**Secondary user groups:**  
- **University students & study groups** splitting paid research tools, AI tutors, or virtual study rooms for a few hours before exams.
- **Freelancers, remote teams & creators** sharing temporary access to paid media/design tools, coworking passes, or workshop sessions.
- **Small gaming & hobby communities** sharing the cost of temporary hosted lobbies, servers, or paid group events.  
  *Their needs:* One-link onboarding without complex wallet setup, transparent per-minute pricing in familiar USD equivalents, automatic access control so no one freerides, and zero post-session bill chasing.

**Who is NOT our intended user:**  
- **Large enterprises with annual procurement contracts and fixed per-seat IT budgets**, where employees do not split ad-hoc session costs out of pocket.
- **Solo users with predictable, heavy daily usage**, for whom a flat monthly subscription is already cheaper and simpler than pay-per-minute metering.
- **Casual offline/in-person bill splitting** (e.g., splitting a restaurant dinner or rent), where one-time post-hoc tools like Splitwise or Venmo are sufficient and continuous second-by-second streaming adds no value.

---

## 5. Market Research and Size

### Research Conducted
- **Pricing & Subscription Fatigue Analysis:** Reviewed current pricing across frontier AI and developer tools (e.g., ChatGPT Pro at $200/mo, Claude Max at $100 to $200/mo, Cursor/IDE seats at $20 to $40/mo, and on-demand GPU cloud rentals). Small teams, students, and hackathon groups repeatedly pay for full monthly seats despite only needing bursty, 15-to-90-minute collaborative sessions.
- **Payment Rail & Competitor Gap Analysis:** Benchmarked existing tools across two categories:
  - *Bill-splitting apps (Splitwise, Venmo, Tricount):* Handle post-hoc settlement only; they cannot meter live time, rebalance dynamically as people join/leave, or gate access to a live resource.
  - *Traditional payment processors (Stripe, PayPal):* Fixed per-transaction fees (~2.9% + $0.30) make 5-second, sub-cent streaming payments economically impossible.
- **Fiber & Web3 Ecosystem Analysis:** Reviewed existing Fiber Network showcase demos (such as 1-to-1 EV charging and Fiber chat) and community discussions. While 1-to-1 streaming is proven, **multi-party live group cost-sharing**, where joining lowers everyone else's per-minute cost, remains an untapped consumer use case.

### Market Sizing (GMV & Platform Revenue at 1.5% Take Rate)
- **TAM (Total Addressable Market): ~$50B+ annual GMV (~$750M/year platform revenue at 1.5%)**  
  Represents global annual spend by prosumers, students, freelancers, and small teams on AI subscriptions, metered LLM/GPU API usage, collaborative SaaS/creator tools, and paid digital study/work spaces.
- **SAM (Serviceable Addressable Market): ~$3B annual GMV (~$45M/year platform revenue at 1.5%)**  
  Focuses specifically on **ad-hoc, short-session group usage** among digitally native, crypto-accessible developers, AI builders, university students, and remote creator teams who can adopt Fiber/stablecoin-backed micropayments.  
  *Bottom-up estimate:* ~15 million active target users globally x ~$200/year in shared pay-per-use session spend = **$3B GMV**.
- **SOM (Serviceable Obtainable Market, Year 1 to 2): ~$7.5M annual GMV (~$112.5K/year initial platform revenue at 1.5%)**  
  Our realistic beachhead across CKB/Fiber communities, global hackathons, indie AI/dev groups, and early SaaS/AI room partners.  
  *Bottom-up estimate:* 50,000 active users (~10,000 small groups of 4 to 5 people) averaging ~$12.50/month ($150/year) in shared AI compute and tool rooms = **$7.5M GMV** (before additional B2B revenue from branded rooms or embedded SDK licensing).

### Key Assumptions
1. **Stablecoin / UDT Support Post-MVP:** Mass-market adoption assumes transitioning from testnet CKB to Fiber **UDT stablecoins (e.g., USDI)** so users pay and price rooms without token volatility.
2. **Low-Friction Onboarding:** Hosted/LSP-backed Fiber channels and 1-click wallet onboarding keep drop-off low compared to self-hosting a node.
3. **Built-in Viral Loop:** Because every additional participant lowers the per-minute cost for everyone already in the room, hosts have a direct financial incentive to share room links, driving organic, low-CAC acquisition.
4. **Monetization Model:** Estimates assume a conservative **1.5% protocol/platform fee** (within our 1% to 2% target range) on settled session volume, excluding upside from enterprise/SaaS white-label rooms or LSP routing fees.

---

## 6. Competition and Differentiation

### Alternatives & Competitors Today
Users currently cobble together four imperfect alternatives:
1. **Post-hoc bill splitters (Splitwise, Venmo, Tricount):** Built for one-time expenses, not live metered sessions. They cannot track exact seconds present, rebalance splits dynamically as people join/leave, or gate access to a live resource.
2. **Individual SaaS subscriptions & account sharing (ChatGPT Pro, Claude Max, Cursor, GPU clouds):** Force users to pay $20 to $200+/month for idle seats, or share passwords in violation of Terms of Service with zero enforcement against freeriders.
3. **Traditional payment processors (Stripe, PayPal):** Fixed per-transaction fees (~2.9% + $0.30) make 5-second, sub-cent streaming economically impossible.
4. **Existing Web3 streaming & L2 demos (Superfluid, Sablier, 1-to-1 Lightning/Fiber demos):** On-chain streaming protocols are designed for payroll/vesting (requiring L1/L2 gas to start/stop/adjust) rather than fast multi-party consumer rooms, while existing Fiber/Lightning demos focus on **1-to-1** payments rather than **multi-party live group cost-sharing with instant access gating**.

**LiveSplit's differentiation:** LiveSplit combines **5-second real off-chain micropayments on Fiber**, **automatic multi-party split rebalancing**, **real-time payment-gated access (including a built-in Shared AI Room)**, and **cryptographically verifiable per-tick receipts** in a 1-click consumer UX.

### Why Now?
1. **Explosion of expensive, bursty AI & compute tools:** Frontier AI models, coding agents, and GPU sessions are priced at $100 to $200+/month per seat or metered per token/minute, creating acute subscription fatigue among students, indie devs, and small teams who only need short collaborative bursts.
2. **Fiber Network makes sub-cent streaming practical:** For the first time on Nervos CKB, Fiber's off-chain payment channels deliver sub-second finality and negligible fees, enabling 5-second micropayment ticks that traditional fintech rails and L1 blockchains simply cannot execute.
3. **Wallet & onboarding UX has crossed the threshold:** With CKB CCC (`@ckb-ccc/connector-react`) and hosted/LSP-assisted Fiber channels, users can join a live streaming room in one click without waiting for L1 channel confirmations.

### What Makes It Hard to Copy or Replace (Defensibility)
- **Built-in economic viral loop:** Every shared room link lowers the per-minute cost for existing participants when new people join, driving organic user acquisition and brand habit around "splitting a LiveSplit room" rather than competing on paid ads.
- **Fiber liquidity & multi-party session infrastructure:** Running reliable, low-latency multi-party payment routing, automated channel liquidity rebalancing, disconnect grace handling, and cryptographic receipt ledgers on Fiber is non-trivial operational infrastructure that compounds in reliability and liquidity depth over time.
- **Distribution moat via Embeddable SDK (Post-MVP):** Once LiveSplit expands into a 5-line embeddable SDK/widget that AI apps, study platforms, and SaaS tools integrate to offer "Split this session with friends," switching costs become high for both providers and returning groups.
- **Multi-party network & trust layer:** Verifiable payment receipts, reputation/active-channel pools, and future UDT stablecoin + P2P hostless splits create a sticky ecosystem where groups keep a funded balance ready to jump into any LiveSplit-enabled room instantly.

---

## 7. Product-Market Fit

### Evidence & Core Assumptions Driving Adoption
1. **Proven existing behavior, broken tooling:** People already split subscriptions, share AI/dev accounts, and reimburse friends via Venmo/Splitwise after group sessions. LiveSplit does not have to invent a new habit; it replaces a painful, manual workaround with instant, automatic settlement.
2. **Immediate, visible economic payoff:** Unlike many Web3 apps where users wonder *why* crypto is needed, LiveSplit delivers an instant financial win: **every person who joins a room visibly lowers everyone else's per-minute cost on screen in real time**, while letting anyone leave at any second without overpaying.
3. **Zero-friction entry:** Combining CKB CCC wallet connect with 1-click pre-funded Fiber testnet onboarding (and future UDT stablecoin + LSP onboarding on mainnet) removes the channel-setup friction that normally kills payment-channel adoption.
4. **High-pain wedge (Shared AI & Dev Compute):** Indie builders, hackathon teams, and students already hit paywalls on $100 to $200/mo AI subscriptions daily, making the built-in **Shared AI Room** an immediate, practical utility from day one.

### How We Will Measure True PMF (Beyond Temporary Incentives)
To prove LiveSplit is becoming a regular habit rather than a one-off hackathon novelty or incentive-driven spike, we track five non-subsidized behavioral signals:
- **Repeat Group Retention (W4 / M2 Cohort Retention):** The percentage of groups/hosts who return to run **2+ unsubsidized sessions per month** with real funds (CKB / UDT stablecoins) after their first room.
- **Organic Viral Coefficient (K-factor) via Join Links:** Percentage of new users who arrive via a friend's `/room/[id]` link rather than marketing, and the **Participant to Host conversion rate** (how many guests later create their own room).
- **Session Completion & Active Streaming Duration:** Average paid session length (e.g., 15 to 60+ minutes of uninterrupted 5-second Fiber ticks) and active usage inside the gated Shared AI Room or linked resource, proving users are paying for real utility rather than testing a single tick.
- **Non-Incentivized Repeat Spend & Low Churn:** Returning users topping up or maintaining an active Fiber channel balance voluntarily with **zero faucet subsidies, rewards, or airdrops**.
- **Provider Pull (Inbound SDK / Room Requests):** AI tool builders, study communities, or SaaS hosts asking to integrate LiveSplit's pay-per-minute room gating into their own apps, confirming two-sided market pull.

**PMF Threshold Signal:** When at least **30%+ of active hosts run weekly recurring sessions** with organic group invites and zero token incentives, and guests routinely convert into hosts for their own teams, LiveSplit has crossed from novelty into habitual infrastructure.

---

## 8. Validation and Traction

**Current Stage (Early Build, Day 1 of Hackathon)**  
We are currently in active development on Day 1 of the hackathon sprint. So far, we have completed:
- **Problem & Ecosystem Validation:** Audited pricing models across frontier AI/developer tools (ChatGPT Pro, Claude Max, Cursor, GPU rentals) and benchmarked existing Web2 splitters and Fiber Network 1-to-1 demos to confirm the gap for real-time, multi-party pay-per-use group rooms.
- **Core Logic & Architecture Validation:** Locked the 100% live-testnet architecture (zero mocks) around the hackathon's self-hosted Fiber cluster constraint, scaffolded the monorepo, and unit-tested the real-time equal-split pricing engine (`SplitCalculator` and Shannons/CKB/USD conversion helpers in `packages/shared`).

**Planned Real-World Testing During the Hackathon (Dec 13 to Dec 18)**  
Before final submission, we will validate LiveSplit with real users on our hosted public Fiber testnet deployment:
1. **Live Multi-User Fiber Testnet Stress Tests:** Run continuous 30-minute+ multi-participant sessions streaming real 5-second Fiber testnet invoices (`new_invoice` -> `send_payment`), measuring settlement latency, split-rebalance accuracy, disconnect auto-removal (`>10s` heartbeat timeout / `2` failed ticks), and browser-side cryptographic receipt verification (`SHA-256(preimage) === payment_hash`).
2. **Community & Peer Testing (Build on CKB / Indie Devs):** Share live **Shared AI Room** links with builders and testers to observe first-time onboarding via both **CKB CCC wallet connect** and the **1-Click Guest Testnet Wallet**, tracking time-to-first-payment, prompt gating responsiveness, and qualitative feedback on pricing clarity and UX friction.
3. **Final Submission Metrics:** In our final submission update on Dec 18, we will include real recorded session telemetry (total live Fiber testnet ticks settled, average tick settlement latency, number of concurrent test participants, and UX adjustments made from tester feedback).

---

## 9. User Experience, Onboarding, and Go-to-Market

### 1. How Users Discover & Understand LiveSplit
Most users discover LiveSplit organically when a friend, teammate, or organizer drops a shareable room link (`/room/[id]`) into Discord, Telegram, Slack, or a study group chat.  
On opening the link, the room join screen communicates the value in under 5 seconds:
- What the room unlocks (e.g., a live **Shared AI Room** or gated resource)
- Who is currently inside and the **live per-minute split** shown in both **USD equivalent and CKB**
- Exactly how much the cost drops the moment they join (e.g., *"Join now to drop the rate from $0.30/min to $0.20/min"*)

### 2. Onboarding Steps & Frictionless UX
**Host Flow (under 30 seconds):**
1. Click **Create Room** -> enter title, total per-minute rate (with quick USD/CKB presets), room type (**Shared AI Room** or **Universal Resource**), optional password, and toggle **"Include Host in split"**.
2. Get an instant shareable `/room/[id]` link and copy it to the group.

**Participant Flow (zero L1 channel wait):**
1. Open the room link and choose one of three paths:
   - **Connect CKB Wallet** via **CKB CCC** (JoyID, MetaMask, OKX, etc.), bridged to an active Fiber testnet channel bound to their wallet identity.
   - **1-Click Guest Testnet Wallet** backed by our hosted pool of pre-funded Fiber testnet channels, so first-time visitors can stream real Fiber payments in seconds without waiting for L1 confirmations.
   - **Bring Your Own Node (BYON)** for power users connecting their own Fiber RPC endpoint.
2. Click **Join & Start Stream** -> real 5-second Fiber micropayments begin automatically, the gated resource or Shared AI workspace unlocks immediately, and the split rebalances live for everyone.
3. Click **Leave** anytime (or close the tab, auto-handled via heartbeat + 1-tick grace) -> billing halts immediately, access locks, and a shareable, cryptographically verifiable receipt (`payment_hash` + `preimage`) is generated.

**How we make it easy to use:**
- **Consumer-grade fintech UI:** Clean dark dashboard with live animated money-flow pulses, clear tabular numbers, and dual **USD + CKB** pricing so users never have to do mental math.
- **Zero manual invoice clicking:** Every 5-second invoice/payment cycle runs seamlessly in the background while keeping full cryptographic transparency in a live transaction feed.
- **Built-in safety nets:** Heartbeat monitoring (`>10s` offline) and `2` failed-tick auto-removal ensure no one keeps paying if their browser crashes or Wi-Fi drops.

### 3. Go-to-Market & User Acquisition Plan
- **Built-in Viral Loop (Primary Growth Engine):** LiveSplit has a structural economic incentive to share: every time a host or participant invites another person, **everyone's per-minute cost drops immediately**. Every session naturally turns guests into future hosts.
- **Phase 1 - Beachhead (CKB/Fiber & Hackathon Communities):** Launch with the built-in **Shared AI Room** across Nervos/CKB Telegram/Discord, Web3 developer Discords, and weekend hackathons where teams urgently need shared access to frontier AI models for 48 hours without buying 4 separate subscriptions.
- **Phase 2 - Indie AI Builders, Students & Creator Communities:** Partner with student study servers, indie hacker groups, and AI prompt-engineering communities to host live pay-per-minute collaborative AI and research rooms, backed by Fiber **UDT stablecoins (e.g., USDI)** post-MVP to remove token volatility.
- **Phase 3 - B2B2C Distribution via Embeddable SDK:** Release a 5-line **LiveSplit Embeddable Widget / SDK** so third-party AI apps, GPU labs, and SaaS tools can add a *"Split this session with friends"* button directly inside their checkout/paywall, turning SaaS providers into our distribution channel while monetizing via a 1% to 2% protocol fee on settled volume and LSP routing fees.

---

## 10. Revenue Model and Sustainability

### Pricing & Revenue Streams
LiveSplit is designed as a **real-yield, transaction-based business** with four complementary revenue layers:
1. **Platform Settlement Fee (Core, 1.5% Take Rate):** A small 1% to 2% fee applied to settled session volume across Universal Resource rooms and third-party hosted rooms, collected seamlessly through the Fiber payment stream.
2. **Managed Shared AI Room Margin:** For built-in **Shared AI Rooms** where LiveSplit provides the underlying LLM/API compute, the room rate covers API token costs plus a transparent **15% to 25% convenience margin**.
3. **B2B Branded Rooms & Embeddable SDK (Post-MVP):** Monthly SaaS subscription ($29 to $199/mo) or reduced-fee enterprise tiers for AI apps, educational platforms, and SaaS providers embedding LiveSplit's *"Split this session with friends"* widget into their own paywalls.
4. **Fiber LSP & Liquidity Routing Fees (Long-Term):** As LiveSplit operates high-uptime Fiber channels and automated rebalancing for consumer sessions, it earns standard Fiber routing/LSP fees on channel liquidity.

### Ongoing Costs & Gross Margins
- **Infrastructure Costs (Low Fixed Overhead):** A lightweight VPS running Dockerized Fiber nodes, Node.js/TypeScript API & WebSocket servers, and SQLite/PostgreSQL costs ~$30 to $100/month initially and scales horizontally only as concurrent rooms grow.
- **Variable Costs:** Off-chain Fiber micropayments carry near-zero network fees, meaning **Universal Resource rooms run at ~80% to 85%+ gross margin** (only server/bandwidth overhead). **Shared AI Rooms** carry LLM API token costs, targeting **15% to 25% net margin** via rate limits and per-room token caps.
- **Mainnet Liquidity Management:** On mainnet, hosted/LSP-assisted onboarding requires working capital for Fiber channel liquidity, offset by periodic automated channel rebalancing and LSP routing fees (while BYON and future browser light-node users bring their own liquidity).

### Customer Acquisition Cost (CAC) & Sustainability Assumptions
- **Naturally Low CAC via Viral Link-Sharing:** Traditional fintech and SaaS products pay high CAC to acquire each user individually. In LiveSplit, **every host brings 2 to 5+ participants into a room**, and participants are financially incentivized to invite others because each new person immediately lowers everyone's per-minute cost. This drives organic, near-zero paid CAC in our early wedge.
- **Zero Reliance on Token Incentives:** LiveSplit does **not** rely on token emissions, liquidity mining, or airdrop subsidies to manufacture usage. Every dollar of revenue comes from real users paying real money to split real metered resources, making the model sustainable from day one of mainnet UDT/stablecoin launch.
- **Break-Even Path:** At modest early scale (e.g., ~$50K/month in settled room volume at a 1.5% fee = $750/month, plus Shared AI room margins), LiveSplit easily covers all core cloud and Fiber node infrastructure costs, scaling cleanly as volume and B2B SDK adoption grow.

---

## 11. Fiber Use and System Design

### Why Fiber Is Essential to LiveSplit
LiveSplit requires **continuous, multi-party micropayments every 5 seconds** that dynamically change amount as participants join or leave. Traditional payment rails (Stripe, PayPal) charge fixed per-transaction fees (~2.9% + $0.30), making sub-cent 5-second billing economically impossible. L1 blockchains cannot handle 5-second group streaming due to block confirmation latency and on-chain gas fees.

**Fiber Network** solves this directly. Its off-chain payment channels on Nervos CKB deliver sub-second settlement and negligible fees, allowing LiveSplit to issue and settle real per-tick invoices (`new_invoice` -> `send_payment`) for every active participant every 5 seconds while producing cryptographic proof (`payment_hash` and `preimage`) for every single tick.

LiveSplit runs **100% on live Fiber testnet with zero mocks or simulated modes**.

### Main User Flow
1. **Create Room:** A host configures a room title, total per-minute rate (displayed in CKB and USD equivalent), room type (**Shared AI Room** or **Universal Resource**), optional password, and an **"Include Host in split"** toggle, generating a shareable `/room/[id]` link.
2. **Join & Connect:** A participant opens the link and joins via one of three options:
   - **CKB Wallet Connect** via `@ckb-ccc/connector-react` (JoyID, MetaMask, OKX, etc.), bound to an active hosted Fiber testnet channel slot.
   - **1-Click Guest Testnet Wallet** backed by our pre-funded Fiber testnet node pool so visitors can stream real payments immediately without waiting for L1 channel confirmations.
   - **Bring Your Own Node (BYON)** by supplying their own Fiber JSON-RPC endpoint.
3. **Live 5-Second Streaming & Dynamic Splitting:** As soon as participants are active, real Fiber micropayments stream every 5 seconds. When a new person joins, everyone's per-minute rate drops automatically on the next tick.
4. **Payment-Gated Access:** The gated resource link or built-in **Shared AI Room** remains unlocked only while a participant's Fiber stream is actively settling.
5. **Instant Leave, Disconnect Safety & Receipts:** Clicking **Leave**, closing the tab (`>10s` missed heartbeat), or failing `2` consecutive payment ticks immediately removes the participant, stops their billing, locks access, rebalances the split for remaining users on the next tick, and generates a verifiable receipt at `/receipt/[sessionId]`.

### How the Key System Components Work Together
- **Frontend (Next.js App Router + React + Tailwind + CKB CCC):** Renders the live dashboard, animated money-flow visualizer, dual CKB/USD rate counters, live Fiber transaction feed, Shared AI Room chat, and browser-side receipt verifier. Connects to the backend over HTTPS REST and WSS WebSockets.
- **Backend Server (Node.js + TypeScript + WebSockets + SQLite WAL):**
  - **REST API & WebSocket Hub (`/ws`):** Handles room creation, join/leave, host controls, real-time room snapshots, and 3-second client heartbeats.
  - **`NodePoolManager`:** Allocates pre-funded Fiber testnet channel slots (`fnn-pool-1..5`) to active participants, verifies live channel balances on boot, validates optional BYON RPC endpoints, and releases slots when users leave.
  - **`TickEngine` (5-Second Billing Loop):** Runs a single-flight loop per active room. On each 5-second tick, it calculates:
    - `divisor = activeParticipants + (includeHostInSplit ? 1 : 0)`
    - `tickAmount = (totalRoomRatePerMin / divisor) / 12`
    It then calls `new_invoice` (`currency: "Fibt"`) on the host Fiber node (`fnn-host`), calls `send_payment` from each active participant's Fiber node, confirms settlement via `get_payment`, persists the `invoice`, `payment_hash`, and `preimage` in SQLite, and broadcasts updated balances and feed events over WebSockets.
  - **`HeartbeatMonitor` & Access Gate:** Enforces the `>10s` disconnect timeout and `1-tick grace` (`2` consecutive failures = auto-remove). The Shared AI endpoint (`/api/rooms/:id/ai`) checks for a recently settled tick before forwarding any prompt to the LLM API.
- **Self-Hosted Fiber Testnet Cluster (Docker Compose on VPS):** Because there is no shared public Fiber testnet LSP, LiveSplit runs a private Docker network (`fiber-net`) containing `fnn-host` and `fnn-pool-1..5` with pre-funded CKB testnet channels (`CHANNEL_READY`), secured behind Caddy HTTPS/WSS with Fiber RPC ports (`8227`) kept strictly internal. A periodic rebalancing script sends reverse Fiber payments (`fnn-host` -> `fnn-pool-N`) to keep testnet pool channels continuously liquid.
- **Cryptographic Receipt Verification:** Every settled tick is exposed on `/receipt/[sessionId]`, where users can inspect raw Fiber invoices and verify `SHA-256(preimage) === payment_hash` directly in the browser via WebCrypto, or export the receipt as JSON/PDF.

---

## 12. Technical Implementation and Roadmap

### Current Technical Stack
- **Monorepo & Testing:** TypeScript workspaces (`packages/shared`, `apps/server`, `apps/web`, `infra/`) with Vitest for unit tests.
- **Frontend:** Next.js (App Router), React, and Tailwind CSS, hosted on Vercel.
- **Backend:** Node.js and TypeScript running a REST API and WebSocket hub (`/ws`) for real-time room snapshots, client heartbeats, and 5-second billing updates.
- **Database:** SQLite in WAL mode storing rooms, participant sessions, Shared AI messages, and every settled Fiber payment tick (`invoice`, `payment_hash`, `preimage`, amount, and timestamp).
- **Infrastructure:** Single Linux VPS running Docker Compose (6-node Fiber testnet cluster, Node.js API/WS server, and Caddy for automatic HTTPS/WSS) with all Fiber RPC ports (`8227`) isolated inside a private Docker bridge network (`fiber-net`).
- **Gated AI Integration:** Live LLM API endpoint gated on server-verified recent Fiber payment settlement.

### CKB and Fiber Tools, Scripts, and SDKs Used
- **Fiber Network (`nervosnetwork/fiber` testnet):** Self-hosted 6-node cluster (`fnn-host` plus `fnn-pool-1..5`) integrated directly via Fiber JSON-RPC (`node_info`, `list_channels`, `open_channel`, `new_invoice` with `currency: "Fibt"`, `send_payment`, and `get_payment`).
- **CKB CCC (`@ckb-ccc/connector-react`):** Official CKB wallet connector supporting JoyID, MetaMask, OKX, and other CKB-compatible wallets.
- **Nervos Pudge Testnet Faucet:** Used to fund native testnet CKB across the node cluster to open real L1-backed Fiber channels.
- **Custom Fiber Operational Scripts:** Automated channel setup (`infra/scripts/open-channels.ts`) and reverse-payment channel liquidity rebalancing (`infra/scripts/rebalance-channels.ts`, routing CKB back from `fnn-host` to `fnn-pool-N` so testnet channels stay continuously liquid).

### What Already Works, What Is Mocked, and What Is Incomplete
- **Zero Mocks:** LiveSplit has no mocked or simulated payment mode. All payment ticks are architected to execute 100% over real Fiber testnet channels with verifiable cryptographic preimages.
- **Already Completed (Day 1):**
  - Full product spec, Fiber RPC architecture, SQLite schema, and 20-phase build plan finalized.
  - Monorepo scaffolded (`packages/shared`, `apps/server`, `apps/web`, `infra/`).
  - Core shared package (`packages/shared`) built and unit-tested, including domain types, `SplitCalculator` dynamic equal-split math, Shannons/CKB/USD formatters, and hex utilities.
- **Currently Incomplete (Scheduled for Dec 13 to Dec 18 Sprint):**
  - **Days 1 to 2:** Deploying the Dockerized 6-node Fiber testnet cluster, funding nodes via Pudge Faucet, opening live `CHANNEL_READY` channels, and implementing `FiberRpcClient`, SQLite WAL repositories, `NodePoolManager`, REST API, and WebSocket hub.
  - **Day 3:** Building the 5-second `TickEngine`, `HeartbeatMonitor` (`>10s` disconnect timeout and `2` failed-tick grace removal), automated channel rebalancing, and the payment-gated `/api/rooms/:id/ai` endpoint.
  - **Day 4:** Building the Next.js dark fintech dashboard, CKB CCC wallet connect, 1-Click Guest Testnet Wallet and BYON RPC onboarding, live money-flow visualizer, Shared AI Room chat, and browser-side WebCrypto receipt verifier (`/receipt/[sessionId]`).
  - **Days 5 to 6:** Production VPS + Vercel deployment, 30-minute multi-user live testnet stress testing, demo video recording, and final submission polish.

### Post-Hackathon Roadmap
1. **Hybrid Traditional Bank + Blockchain Wallet Interoperability:** Allow users to use traditional bank accounts and cards (via Stripe, Paystack, Open Banking, ACH/SEPA, and virtual Apple Pay / Google Pay cards) mutually alongside their blockchain wallets — enabling direct bank transfers, paying into live rooms and splitting bills straight from a bank account or crypto wallet, and settling host payouts to either rail seamlessly.
2. **Fiber UDT / Stablecoin Streaming:** Move from native CKB to Fiber UDT stablecoins (such as USDI) so rooms are priced and settled with zero token volatility.
3. **Browser / WASM Fiber Light Nodes & Self-Custodial LSPs:** Replace hosted testnet pool slots with seamless self-custodial channel onboarding directly from user wallets.
4. **Hostless P2P Multi-Party Redistribution:** Expand beyond the host-centric MVP model to support true peer-to-peer group splits.
5. **Usage-Based and Weighted Splitting:** Support dynamic weights (such as per-token AI prompt billing or custom percentage shares) alongside equal splits.
6. **AI Agent Wallets:** Allow autonomous AI agents to join rooms and stream Fiber micropayments for shared compute, data, or API access.
7. **Embeddable LiveSplit SDK / Widget:** Package LiveSplit into a 5-line drop-in widget so any SaaS, AI platform, or study tool can offer live group pay-per-use directly inside its paywall.

---

## 13. Security, Regulation, and Key Risks

### 1. Security and Operational Risks (with Safeguards)
- **Fiber Node RPC Exposure and Key Security:** If Fiber JSON-RPC endpoints (`8227`) were exposed publicly, attackers could trigger unauthorized payments or drain channels.  
  *Safeguard:* All 6 Fiber nodes run inside a private Docker bridge network (`fiber-net`) with RPC ports strictly blocked from the public internet. Node keys are encrypted with `FIBER_SECRET_KEY_PASSWORD`, and only the Caddy HTTPS/WSS reverse proxy is exposed.
- **Unintended Billing After Browser Crashes or Network Drops:** A participant whose tab closes or Wi-Fi drops could keep getting billed if disconnects are not handled immediately.  
  *Safeguard:* Clients send 3-second WebSocket heartbeats; anyone offline for `>10s` or failing `2` consecutive payment ticks is automatically removed, halting billing, locking access, and rebalancing the remaining group on the next tick.
- **Shared AI Room Abuse and API Cost Spikes:** A paying user could flood the LLM endpoint with oversized prompts to exhaust the host's API budget.  
  *Safeguard:* Server-side verification confirms a settled Fiber tick within the last 15 seconds before forwarding any prompt, combined with per-user rate limits and max-token caps.
- **Channel Liquidity Depletion:** Continuous one-way streaming from participant nodes to the host node can drain channel outbound capacity.  
  *Safeguard:* Automated reverse-payment rebalancing (`rebalance-channels.ts`) keeps testnet pool channels continuously liquid during the hackathon, while mainnet shifts liquidity to self-custodial user channels and BYON/LSP routing.

### 2. Regulatory and Jurisdictional Risks
- **Custody and Money Transmission (US FinCEN / State MTLs, EU MiCA, UK FCA, Singapore MAS):**  
  While our hackathon MVP uses a hosted pool of pre-funded Fiber testnet nodes to give visitors 1-click onboarding, operating hosted custodial channels with real money on mainnet could classify the platform as a Money Services Business (MSB), VASP, or MiCA Crypto-Asset Service Provider (CASP).  
  *Safeguard:* The hackathon deployment runs strictly on **Fiber testnet** (zero real monetary value). For mainnet, LiveSplit is architected to transition to **non-custodial onboarding** (BYON, browser/WASM Fiber light nodes, and user-controlled wallets connecting directly to Fiber LSPs) so LiveSplit never custodies user funds.
- **Consumer Protection and Transparent Metering (US FTC, EU Consumer Directives):**  
  Automated 5-second micropayments require clear user consent and predictable spend limits.  
  *Safeguard:* Clear upfront dual pricing (USD equivalent + CKB), live running totals, 1-click Leave, automatic disconnect shutoff, verifiable cryptographic receipts, and planned per-session spend caps prior to mainnet launch.
- **Third-Party SaaS Terms of Service:**  
  If hosts use Universal Rooms to resell personal logins to third-party SaaS apps, it could violate those vendors' Terms of Service.  
  *Safeguard:* Focus LiveSplit's primary product and GTM on **API-metered compute (such as our Shared AI Room)**, creator-owned paid rooms, and official B2B Embeddable SDK integrations with SaaS/AI providers rather than password sharing.
- **Tax and Accounting Compliance:**  
  Hosts earning CKB or stablecoins from paid rooms may face income-tax reporting obligations in their home jurisdictions.  
  *Safeguard:* Built-in downloadable JSON/PDF receipts with timestamps, CKB amounts, and USD equivalents at settlement simplify recordkeeping.

### 3. Areas Where We Need Expert Advice
1. **Non-Custodial Mainnet Architecture Review:** Legal guidance across the **EU (MiCA)**, **US (FinCEN)**, and **Singapore/Hong Kong** on structuring Fiber LSP channel onboarding and platform fee collection (1% to 2%) without triggering money-transmitter or custodial VASP licensing.
2. **Stablecoin (UDT) Compliance:** Jurisdictional rules around settling consumer micropayments in Fiber UDT stablecoins (such as USDI) across global users.
3. **Terms of Service and Content Liability:** Clear legal boundaries for host-created Universal Rooms and acceptable-use policies for collaborative LLM outputs in Shared AI Rooms.
