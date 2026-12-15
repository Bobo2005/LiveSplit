# LiveSplit

**LiveSplit** is a real-time group payment and cost-splitting web app built on **Nervos CKB** and the **Fiber Network**.

Instead of one person fronting a bill and chasing friends later, participants join a live room and split the cost automatically every **5 seconds** with zero network fees. As people join or leave, everyone's per-minute rate recalculates on the next tick, billing stops immediately on leave or disconnect, and every payment produces a browser-verified bank-statement receipt (`SHA-256(preimage) === payment_hash`).

---

## What It Does

LiveSplit supports three room modes:

1. **Shared AI Compute Rooms** — Split a live Gemini AI session across everyone in the room. Chat access is strictly gated by active Fiber micropayments; leaving stops billing and locks the chat immediately.
2. **Universal Live Rooms** — Meter any shared session (study room, coworking pass, tutoring, private link/notes) by the second with dynamic equal splitting (`rate / active_payers`).
3. **Instant Bill Splits** — Split a fixed group bill (dinner, tickets, shared plan) in one tap per participant.

Key product features:
- **Wallet-gated privacy:** Users must connect a CKB-compatible wallet (via [CKB CCC](https://github.com/ckb-devrel/ccc) — JoyID, MetaMask, OKX, UniSat, etc.) to create rooms, join/pay, or view receipts. Each receipt is authorized per wallet so no other user can view another wallet's statement or transaction hashes.
- **Bank-statement PDF receipts:** Every session generates a printable, tabular statement with timestamps, transaction types, full payment hashes, running balances, and in-browser `SHA-256` verification.
- **Host payouts (95% / 5%):** Hosts can withdraw collected funds (95% net to their own CKB wallet or directly to a merchant address) via CKB Testnet L1 transactions verifiable on [Pudge Explorer](https://pudge.explorer.nervos.org/).

---

## How It Uses Fiber Network

LiveSplit runs **real off-chain Fiber Network micropayments** on CKB Pudge Testnet (`Fibt`) — no mocked payments:

- **6-Node Fiber Cluster (`infra/`):** Self-hosts 1 receiver node (`fnn-host`) and 5 payer pool nodes (`fnn-pool-1` through `fnn-pool-5`) with funded `CHANNEL_READY` payment channels on CKB Testnet.
- **5-Second HTLC Streaming (`TickEngine`):** Every 5 seconds, the server requests a real Fiber invoice (`new_invoice`) from `fnn-host` for each active participant's exact current share and settles it (`send_payment`) from the participant's assigned Fiber node (or their own BYON Fiber RPC node).
- **Cryptographic Receipts:** Each settled tick stores the Fiber `invoice_address`, `payment_hash`, and `payment_preimage` in SQLite (WAL mode). The web app independently verifies `SHA-256(preimage) === payment_hash` in the browser using WebCrypto.
- **Disconnect Protection (`HeartbeatMonitor`):** Clients send 3-second WebSocket heartbeats. Anyone offline for `>10s` or failing `2` consecutive payment ticks is automatically removed so billing stops and remaining shares rebalance.
- **On-Chain CKB L1 Bridge (`TreasuryService`):** Uses `@ckb-ccc/core` on CKB Public Testnet to verify wallet top-up deposits on-chain and broadcast real L1 host/merchant payouts.

---

## Monorepo Structure

| Path | Description |
| --- | --- |
| `apps/web` | Next.js 15 + React 19 frontend (CCC wallet connect, live room dashboard, Shared AI chat, bank-statement PDF receipts, browser SHA-256 verifier) |
| `apps/server` | Express + WebSocket + SQLite backend (`TickEngine`, `HeartbeatMonitor`, `FiberRpcClient`, `NodePoolManager`, `TreasuryService`, `AiService`) |
| `packages/shared` | Shared TypeScript types, Shannon/CKB math, and dynamic split calculators |
| `infra/` | Docker Compose 6-node Fiber testnet cluster, node configs, and funding/channel/rebalancing scripts |

---

## Prerequisites

- **Node.js 20+** and **npm**
- **Docker** and **Docker Compose** (for the 6-node Fiber Testnet cluster)
- **CKB Pudge Testnet Faucet** funds: https://faucet.nervos.org/
- **Browser wallet** supported by CKB CCC (e.g., JoyID, MetaMask, OKX Wallet) with CKB Testnet funds
- *(Optional, for Shared AI rooms)* A **Google Gemini API key** (`AIza...` from [Google AI Studio](https://aistudio.google.com/apikey)) or a **Vertex AI Express Mode key** (`AQ...` with `aiplatform.googleapis.com` enabled)

---

## Quick Start: Run the Demo Locally

### 1. Install dependencies
```bash
npm install
npm run build
```

### 2. Configure `.env`
Copy the template and edit the values:
```bash
cp .env.example .env
```
See the [Configuration Example](#configuration-example) section below for all fields.

### 3. Generate Fiber node keys & fund them on CKB Testnet
Generate keys for the 6 Fiber nodes (`infra/fiber-data/<node>/ckb/key`):

**Windows (PowerShell):**
```powershell
.\infra\scripts\init-keys.ps1
```

**macOS / Linux:**
```bash
bash infra/scripts/init-keys.sh
```

Print all 6 derived `ckt1...` addresses and their live testnet balances:
```bash
npm run fiber:addresses
```

Claim testnet CKB at https://faucet.nervos.org/ for each address:
- `fnn-host`: at least **500 CKB**
- `fnn-pool-1` .. `fnn-pool-5`: at least **5,500 CKB each** (covers a `5,000 CKB` channel + commitment reserve + L1 fees)

Re-run `npm run fiber:addresses` until all 6 nodes report `READY`.

### 4. Start the 6-node Fiber cluster & open channels
```bash
docker compose --env-file .env -f infra/docker-compose.yml up -d
npm run fiber:open-channels
```

Verify that all 6 nodes are reachable and all 5 channels are `CHANNEL_READY`:
```bash
npm run fiber:health
npm run fiber:smoke-test
```

### 5. Start the backend server and web app
Open two terminals from the repository root:

**Terminal 1 — Backend API & WebSocket server (`http://localhost:4000`):**
```bash
npm run dev:server
```

**Terminal 2 — Next.js web app (`http://localhost:3000`):**
```bash
npm run dev:web
```

### 6. Try the demo flow
1. Open http://localhost:3000 and confirm the navbar shows `NETWORK : FIBER TESTNET (5/5)`.
2. Click **Connect wallet** and connect your CKB-compatible wallet.
3. Click **Create a room**, choose **Shared AI**, **Live Session**, or **Instant Bill Split**, and create the room.
4. Copy the room invite link, open it in a second browser profile/window, connect a second wallet, and join.
5. Watch the live 5-second Fiber micropayments settle in the visualizer and ledger, then click **End session** or **Leave and stop billing** to open your verified bank-statement receipt (`/receipt/<roomId>`) and click **Print / Save PDF**.

---

## Configuration Example

Create a `.env` file in the repository root:

```env
# --- Backend Server ---
PORT=4000
NODE_ENV=development
FRONTEND_ORIGIN=http://localhost:3000
DATABASE_PATH=./data/livesplit.db
CKB_USD_RATE=0.01

# --- Fiber Network Testnet Cluster (Localhost RPCs) ---
FIBER_SECRET_KEY_PASSWORD=change_me_strong_password
FIBER_HOST_RPC_URL=http://127.0.0.1:8227
FIBER_POOL_RPC_URLS=http://127.0.0.1:8237,http://127.0.0.1:8247,http://127.0.0.1:8257,http://127.0.0.1:8267,http://127.0.0.1:8277
MIN_CHANNEL_BALANCE_SHANNONS=1000000000

# --- Shared AI Room (Gemini API or Vertex AI Express) ---
# Standard AI Studio key (AIza...) uses LLM_BASE_URL; Vertex Express keys (AQ...) auto-route to aiplatform.googleapis.com
LLM_API_KEY=your_gemini_api_key_here
LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
LLM_MODEL=gemini-2.5-flash

# --- Platform Fee & CKB Testnet L1 Treasury (Top-ups & Host Payouts) ---
PLATFORM_FEE_BPS=500
TREASURY_CKB_ADDRESS=ckt1...
TREASURY_PRIVATE_KEY=0x...

# --- Frontend (Next.js) ---
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_WS_URL=ws://localhost:4000/ws
NEXT_PUBLIC_CKB_USD_RATE=0.01
```

> **Tip:** If you set `TREASURY_PRIVATE_KEY` (a raw 64-hex-character CKB private key), `TREASURY_CKB_ADDRESS` is derived automatically if left blank. Make sure the treasury address is funded with testnet CKB from the faucet before testing host payouts.
>
> To derive a `ckt1...` address from any raw hex private key:
> ```bash
> npx tsx -e "import { ccc } from '@ckb-ccc/core'; new ccc.SignerCkbPrivateKey(new ccc.ClientPublicTestnet(), '0xYOUR_KEY').getRecommendedAddress().then(console.log)"
> ```

---

## Useful Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev:server` | Start backend API & WebSocket server with watch mode |
| `npm run dev:web` | Start Next.js frontend dev server on port 3000 |
| `npm test` | Run unit and route tests across workspaces |
| `npm run build` | Type-check and build all workspaces |
| `npm run fiber:addresses` | Show CKB Testnet funding addresses and balances for all 6 Fiber nodes |
| `npm run fiber:open-channels` | Open and wait for `CHANNEL_READY` channels from `fnn-pool-1..5` to `fnn-host` |
| `npm run fiber:health` | Check RPC health and channel liquidity across the cluster |
| `npm run fiber:smoke-test` | Run a single live end-to-end Fiber payment smoke test |
| `npm run fiber:rebalance` | Rebalance outbound channel capacity back from `fnn-host` to pool nodes |
| `npm run test:e2e` | Run the multi-user end-to-end stress test against the live cluster |

---

## Known Limitations

- **Testnet only:** Currently configured strictly for **CKB Pudge Testnet** and **Fiber Testnet** (`Fibt`). Do not use mainnet keys or real funds.
- **5 concurrent pool slots:** The self-hosted Docker cluster runs 5 pool payer nodes (`fnn-pool-1..5`), capping concurrent pooled participants at 5 unless users supply their own Fiber node RPC (`byon_rpc`).
- **Channel liquidity rebalancing:** Continuous streaming moves liquidity one way (`pool -> host`). If pool channels run low after long sessions, run `npm run fiber:rebalance`.
- **CKB L1 minimum cell capacity (61 CKB):** On-chain top-ups and host payouts require at least **61 CKB** per transaction due to CKB's minimum cell size rule.
- **No signed wallet session challenge yet:** Per-wallet receipt authorization currently checks the connected wallet address header (`x-wallet-address`) plus host/session tokens; production mainnet deployment should add cryptographic wallet signature challenges (SIWE / CKB message signing).
- **Single-node SQLite storage:** Uses local SQLite (`apps/server/data/livesplit.db`), suited for single-server hackathon/VPS deployments rather than horizontally scaled clusters.

---

## Roadmap

1. **Traditional Bank + Blockchain Wallet Interoperability** — Link traditional bank accounts and cards (Stripe, Paystack, Open Banking, Apple Pay / Google Pay) mutually alongside blockchain wallets so users can transfer from their bank, pay into live rooms, split bills, and settle payouts to either rail seamlessly.
2. **Fiber UDT Stablecoin Streaming (USDI)** — Price and settle 5-second splits in dollar-pegged stablecoins with zero volatility.
3. **Browser / WASM Fiber Light Nodes & Self-Custodial LSPs** — Replace hosted pool slots with non-custodial in-browser channels.
4. **Weighted Splits, AI Agent Wallets & Embeddable SDK** — Support per-token AI billing, autonomous agent payers, and a drop-in widget for third-party SaaS/AI apps.
