# LiveSplit — Project Memory (Single Source of Truth)

> Read this file at the start of every new coding session. It stores locked architectural decisions, non-negotiable invariants, exact Fiber/CKB protocol parameters, and project conventions.

---

## 1. Non-Negotiable Rules & Invariants

1. **ZERO MOCKS / ZERO DEMO MODES / ZERO JUDGE MODES:** Every payment tick on the hosted web app MUST execute a real Fiber Network testnet (`Fibt`) transaction (`new_invoice` on Host node → `send_payment` on Participant node). Never add fake/simulated payment modes, "judge mode", or hackathon jargon inside the product UI — LiveSplit is built and presented as a real consumer fintech product.
2. **NO SHARED PUBLIC LSP EXISTS:** Per hackathon rules, we self-host our own Dockerized Fiber testnet cluster (`fnn-host` + `fnn-pool-1..5`) on our VPS with pre-opened, pre-funded CKB testnet channels.
3. **REAL CONNECT WALLET:** Frontend MUST include a real **Connect Wallet** button using `@ckb-ccc/connector-react` (supporting JoyID, MetaMask, OKX, etc.) bridged to our hosted Fiber testnet channel pool, PLUS a **1-Click Guest Testnet Wallet** option and optional **BYON Fiber Node RPC**.
4. **5-SECOND INVOICE-PER-TICK:** Micropayments stream every **5 seconds** via `new_invoice` + `send_payment` (NOT keysend), producing cryptographic `invoice_address`, `payment_hash`, and `payment_preimage` receipts per tick.
5. **NATIVE TESTNET CKB + USD DISPLAY:** Channels and invoices use native testnet CKB (`currency: "Fibt"`, hex Shannons where `1 CKB = 100,000,000 Shannons`). UI displays both CKB and approximate USD equivalent.
6. **LIVE EQUAL SPLIT FORMULA:**
   - `divisor = activeParticipants + (room.includeHostInSplit ? 1 : 0)`
   - `perMinuteShare = room.ratePerMin / divisor`
   - `tickAmount = perMinuteShare / 12` (5-second ticks)
   - Minimum floor per tick: `>= 1,000,000 Shannons` (`0.01 CKB`).
7. **HEARTBEAT + 1-TICK GRACE:**
   - Browser sends WS `heartbeat` every `3s`.
   - Offline `> 10s` → auto-remove, stop billing, release pool slot, lock Shared AI Room, rebalance on next tick.
   - `1` failed Fiber payment → `grace_warning`. `2` consecutive failed payments → auto-remove & rebalance.
8. **THREE LIVE ROOM MODES (ALL 100% REAL FIBER TESTNET):**
   - `shared_ai`: 5-second Fiber streaming + real collaborative AI chat unlocked ONLY while actively `paying` with a recent settled Fiber tick.
   - `universal`: 5-second Fiber streaming + gated resource URL/notes unlocked while `paying`.
   - `instant_split`: One-time instant group bill split (restaurants, concerts, events, shared gym/tool subscriptions) — Host sets `totalBillShannons` and `targetPayers`; each participant settles their exact equal share (`totalBillShannons / targetPayers`) in one ~230ms zero-fee Fiber `new_invoice` → `send_payment` settlement, immediately releasing their pool slot and updating the unified receipt (`X / N Paid`).
9. **PRIVATE RPC PORTS:** Fiber node RPC ports (`8227`) MUST NEVER be exposed publicly. Only Caddy HTTPS/WSS (`443`) is public on the VPS.
10. **VPS FRESH KEYS REMINDER (PHASE 17):** Local dev uses `change_me_strong_password` — when deploying to the public VPS in Phase 17, ALWAYS generate fresh Fiber node keys on the VPS with a brand-new strong `FIBER_SECRET_KEY_PASSWORD` (never copy local `fiber-data/` or local `.env` password to production).
11. **VISUAL IDENTITY:** Sleek Dark Fintech Studio (Linear/Stripe-inspired dark surfaces `#09090B`/`#111114`, emerald `#10B981` + cyan `#06B6D4` live flow pulses, `tabular-nums` on all counters).

---

## 2. Exact Fiber & CKB Technical Constants

### Fiber Network Node (`fnn`)
- **Docker Image:** `nervos/fiber:latest` (or `ghcr.io/nervosnetwork/fiber`)
- **Command:** `fnn -c /app/config.yml -d /app/data`
- **Env Vars:** `FIBER_SECRET_KEY_PASSWORD`, `RUST_LOG=info,fnn=debug`
- **Ports:** `8228` (P2P), `8227` (JSON-RPC 2.0)
- **Testnet Currency:** `"Fibt"`
- **CKB Testnet RPC:** `https://testnet.ckb.dev/rpc`
- **CKB Testnet Faucet:** `https://faucet.nervos.org/`
- **Shannons Conversion:** `1 CKB = 100_000_000 Shannons` (`0x5f5e100`)
- **Key JSON-RPC Methods:**
  - `node_info` — returns `node_id` (pubkey), `addresses`, `channel_count`
  - `connect_peer` — connects to peer multiaddr
  - `open_channel` — opens CKB testnet channel with peer
  - `list_channels` — inspects `CHANNEL_READY`, `local_balance`, `remote_balance`
  - `new_invoice` — params: `{ amount, currency: "Fibt", description, expiry, final_cltv: "0x28", payment_preimage, hash_algorithm: "sha256" }`
  - `send_payment` — params: `{ invoice }`
  - `get_payment` — params: `{ payment_hash }` → poll until `"Success"` or `"Failed"`
- **Receipt Verification:** `SHA-256(bytes(payment_preimage)) === payment_hash`

### CKB CCC (`@ckb-ccc/connector-react`)
- Must be wrapped in a `"use client"` component (`Providers.tsx`) for Next.js App Router.
- Provider: `<ccc.Provider name="LiveSplit">{children}</ccc.Provider>`
- Hook: `const { wallet, open, disconnect, client, signerInfo } = ccc.useCcc();`

---

## 3. Hackathon Metadata & Deadlines

- **Hackathon:** Show Me the Use Case: Fiber Network Product Hackathon
- **Platform:** CKBoost (`https://ckboost.netlify.app/campaign/0x279c0e333974713deec12ddb210bb787ae07ae54b884cbc141d26fe9f03ca450`)
- **Deadline:** Friday, 18 December 2026, 23:59 UTC (NO extensions)
- **Prize Target:** 1st Place ($6,500 out of $20,000 pool)
- **VC Advisory Partners:** BlockDev (MDI Venture, BRI Venture)
- **AI Allowance:** Up to $20 claimable upon successful submission
- **Code Requirement:** Does not need to be open source, but must be made privately available to judges.

---

## 4. Curated Official Reference Links

- **CKB Intro:** https://docs.nervos.org/docs/ckb-fundamentals/nervos-blockchain
- **How CKB Works:** https://docs.nervos.org/docs/getting-started/how-ckb-works
- **CKB AI Resources:** https://docs.nervos.org/docs/ai-agents/ai-resource
- **Learn CKB (24 lessons):** https://website-sooty-chi-72.vercel.app/lessons
- **Learn CKB in 45 min:** https://github.com/truthixify/learn-ckb-in-45-minutes
- **Fiber Docs:** https://www.fiber.world/docs
- **Fiber Interactive Tutorials:** https://www.fiber.world/docs/build/interactive-tutorials
- **Fiber Toolchain:** https://www.fiber.world/docs/build/toolchain
- **Fiber Showcase:** https://www.fiber.world/showcase
- **Fiber Hackathon Docs:** https://github.com/RetricSu/fiber-hackathon-docs/tree/master
- **Fiber Storybook (Pico):** https://talk.nervos.org/t/fiber-storybook-explaining-fiber-through-pico-s-airport-journey/
- **Demo — Charge as you go (EV):** https://talk.nervos.org/t/charge-as-you-go-running-fiber-network-inside-an-ev-charging-scenario-fiber-network/
- **Demo — Fiber Chat:** https://talk.nervos.org/t/fiber-chat-a-decentralized-social-demo-based-on-fiber-network/
- **Build on CKB Telegram:** https://t.me/+FpFa74ubID4xNzg0

---

## 5. Change Log of Locked Decisions

- **2026-12-13:** Added **Instant Bill Split** (`instant_split`) as a 3rd room mode (restaurants, concerts, events, shared gym/tool subscriptions) alongside `shared_ai` and `universal`, extending the build guide cleanly from Phase 7 onward while keeping the primary demo anchored on live 5-second streaming.
