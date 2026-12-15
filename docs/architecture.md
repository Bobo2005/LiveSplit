# LiveSplit — Technical Architecture

**Version:** 1.0 (Locked)  
**Network:** Nervos CKB Testnet (`Pudge`) + Fiber Network Testnet (`Fibt`)  
**Zero-Mock Guarantee:** All session payments execute real `new_invoice` and `send_payment` JSON-RPC calls against live `fnn` (Fiber Network Node) instances.

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    subgraph Browser["Client Browser (Next.js App Router on Vercel)"]
        UI["Sleek Dark Fintech UI\n(Dashboard + Shared AI Room)"]
        CCC["CKB CCC Wallet\n(@ckb-ccc/connector-react)"]
        WSClient["WebSocket Client\n(Live State + 3s Heartbeat)"]
    end

    subgraph VPS["Single VPS (Docker Compose + Caddy HTTPS)"]
        Caddy["Caddy Reverse Proxy\n(TLS / WSS / HTTPS)"]
        API["Node.js + TypeScript Server\n(Express/Fastify + ws)"]
        TickEngine["5s Billing Tick Engine\n& Split Calculator"]
        SQLite[("SQLite (WAL Mode)\nRooms, Participants, Ticks, Chat")]

        subgraph FiberCluster["Private Docker Network: Fiber Testnet Cluster"]
            HostNode["fnn-host (Host Node)\nRPC:8227 | P2P:8228"]
            P1["fnn-pool-1\nOpen CKB Channel -> Host"]
            P2["fnn-pool-2\nOpen CKB Channel -> Host"]
            P3["fnn-pool-3\nOpen CKB Channel -> Host"]
            P4["fnn-pool-4\nOpen CKB Channel -> Host"]
            P5["fnn-pool-5\nOpen CKB Channel -> Host"]
        end
    end

    CKB["CKB Testnet RPC\nhttps://testnet.ckb.dev/rpc"]
    LLM["LLM API\n(OpenAI / Gemini / OpenRouter)"]
    BYON["Optional User BYON\nExternal Fiber Node RPC"]

    UI <--> Caddy
    CCC --> UI
    WSClient <--> Caddy
    Caddy <--> API
    API <--> TickEngine
    API <--> SQLite
    TickEngine <--> SQLite
    TickEngine -->|"new_invoice"| HostNode
    TickEngine -->|"send_payment"| P1
    TickEngine -->|"send_payment"| P2
    TickEngine -->|"send_payment"| P3
    TickEngine -->|"send_payment"| P4
    TickEngine -->|"send_payment"| P5
    TickEngine -.->|"Optional BYON send_payment"| BYON
    P1 & P2 & P3 & P4 & P5 <-->|"Real Fiber L2 Channels"| HostNode
    HostNode & P1 & P2 & P3 & P4 & P5 --> CKB
    API -->|"Gated AI Prompts"| LLM
```

---

## 2. Fiber Network Topology & Real Testnet Setup

Because the hackathon announcement explicitly notes **there is no shared public Fiber LSP service**, LiveSplit self-hosts a dedicated **Fiber Testnet Cluster** on a single VPS using Docker Compose:

### Node Layout
- **`fnn-host` (1 node):** Receives all session micropayments. Generates fresh Fiber invoices (`new_invoice`) every 5 seconds per active participant.
- **`fnn-pool-1` .. `fnn-pool-5` (5 nodes):** Pre-funded participant nodes, each maintaining an active, pre-opened **CKB testnet payment channel** directly with `fnn-host` (e.g., `5,000 CKB` local funding per channel from the Nervos Pudge Faucet).
- **Why 5 Pool Nodes?**
  - Supports up to 5 simultaneous live participants streaming real Fiber payments in parallel with zero L1 wait time.
  - Because channels are direct 1-hop (`fnn-pool-N` → `fnn-host`), 5-second HTLC settlement completes in **< 200ms** with near-zero routing failure risk.
  - When a participant leaves or a session ends, their pool node slot is released back to the pool for the next visitor.
  - A periodic **channel health / liquidity script** checks `list_channels` on all pool nodes and alerts/rebalances if local balance drops low.

### Fiber Node Configuration (`config.yml` per node)
Each node mounts its own `config.yml` and persistent data directory (`./fiber-data/<node>/ckb/key`):
```yaml
fiber:
  listening_addr: "/ip4/0.0.0.0/tcp/8228"
  bootnode_addrs: []
  announce_listening_addr: true
  chain: testnet
  scripts:
    # Standard Fiber testnet funding/commitment/HTLC scripts from nervosnetwork/fiber config/testnet/config.yml
rpc:
  listening_addr: "0.0.0.0:8227"
ckb:
  rpc_url: "https://testnet.ckb.dev/rpc"
  udt_whitelist: []
services:
  - fiber
  - rpc
  - ckb
```
*(Exact script hashes are copied directly from the official `nervosnetwork/fiber` repository's `config/testnet/config.yml` during Phase 1 so there are zero script mismatches.)*

### Exact Fiber JSON-RPC Protocol Used by LiveSplit

All numeric amounts in Fiber JSON-RPC are **hex-encoded Shannons** (`1 CKB = 100,000,000 Shannons = 10^8`).

1. **Node Discovery (`node_info`)**
   ```json
   { "id": 1, "jsonrpc": "2.0", "method": "node_info", "params": [] }
   ```
   Returns `node_id` (pubkey), `addresses`, `channel_count`, etc.

2. **Channel Verification (`list_channels`)**
   ```json
   { "id": 2, "jsonrpc": "2.0", "method": "list_channels", "params": [{ "include_closed": false }] }
   ```
   Returns `channels[]` with `channel_id`, `state.state_name` (`"CHANNEL_READY"`), `local_balance`, `remote_balance`.

3. **Create Tick Invoice on Host Node (`new_invoice`)**
   Backend generates a cryptographically random 32-byte `payment_preimage` (`0x` + 64 hex chars) per tick:
   ```json
   {
     "id": 3,
     "jsonrpc": "2.0",
     "method": "new_invoice",
     "params": [
       {
         "amount": "0x5f5e100",
         "currency": "Fibt",
         "description": "LiveSplit room:abc123 tick:42",
         "expiry": "0x3c",
         "final_cltv": "0x28",
         "payment_preimage": "0x<64-hex-chars>",
         "hash_algorithm": "sha256"
       }
     ]
   }
   ```
   Returns `{ "invoice_address": "fibt1...", "invoice": { "data": { "payment_hash": "0x...", ... } } }`.

4. **Pay Tick Invoice from Participant Node (`send_payment`)**
   ```json
   {
     "id": 4,
     "jsonrpc": "2.0",
     "method": "send_payment",
     "params": [
       {
         "invoice": "fibt1..."
       }
     ]
   }
   ```
   Returns `{ "payment_hash": "0x...", "status": "Inflight" | "Success" | "Failed", "fee": "0x..." }`.

5. **Confirm Settlement (`get_payment`)**
   If `send_payment` returns `"Inflight"` or `"Created"`, poll `get_payment` (every 200ms up to 3.5s) until `status === "Success"` or `"Failed"`:
   ```json
   {
     "id": 5,
     "jsonrpc": "2.0",
     "method": "get_payment",
     "params": [{ "payment_hash": "0x..." }]
   }
   ```

6. **Cryptographic Receipt Verification**
   Because the Host generated `payment_preimage` with `hash_algorithm: "sha256"`, anyone (including the browser receipt UI!) can independently verify:
   `SHA-256(hexToBytes(payment_preimage)) === payment_hash`.

---

## 3. Monorepo & Folder Structure

```text
LiveSplit/
├── docs/                       # PRD, Architecture, Plan, Memory, Handoff, TODO, 20-Phase Prompts
├── infra/
│   ├── docker-compose.yml      # fnn-host, fnn-pool-1..5, server, caddy
│   ├── Caddyfile               # HTTPS + WSS reverse proxy
│   ├── fiber-configs/          # Official testnet config.yml templates per node
│   └── scripts/
│       ├── init-keys.sh        # Generate/import testnet keys for 6 Fiber nodes
│       ├── open-channels.ts    # Connect peers & open CKB testnet channels to fnn-host
│       └── check-health.ts     # Verify all 6 nodes & CHANNEL_READY balances
├── packages/
│   └── shared/                 # Shared TypeScript types, split math, CKB/Shannon formatters
├── apps/
│   ├── server/                 # Node.js + TypeScript (Express + ws + better-sqlite3)
│   │   ├── src/
│   │   │   ├── index.ts        # HTTP + WS server bootstrap
│   │   │   ├── db/             # SQLite schema, migrations, queries
│   │   │   ├── fiber/          # FiberRpcClient, NodePoolManager, PaymentService
│   │   │   ├── engine/         # TickEngine (5s loop), SplitCalculator, HeartbeatMonitor
│   │   │   ├── ai/             # Gated Shared AI Room provider client
│   │   │   ├── routes/         # REST API routes (rooms, receipts, network, ai)
│   │   │   └── ws/             # WebSocket hub & room broadcast manager
│   └── web/                    # Next.js (App Router) + React + Tailwind CSS
│       ├── src/
│       │   ├── app/            # /, /create, /room/[id], /receipt/[id]
│       │   ├── components/     # Providers (CCC), WalletConnect, FlowVisualizer,
│       │   │                   # ParticipantList, FiberLedger, SharedAiPanel, ReceiptCard
│       │   └── lib/            # API client, WS hook, SHA-256 verifier, USD formatter
└── plan.md
```

---

## 4. Database Schema (SQLite — WAL Mode)

```sql
CREATE TABLE rooms (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  room_type TEXT NOT NULL CHECK (room_type IN ('universal', 'shared_ai', 'instant_split')),
  rate_per_min_shannons INTEGER NOT NULL DEFAULT 0,
  total_bill_shannons INTEGER,
  target_payers INTEGER,
  include_host_in_split INTEGER NOT NULL DEFAULT 0,
  max_participants INTEGER NOT NULL DEFAULT 5,
  password_hash TEXT,
  resource_url TEXT,
  resource_notes TEXT,
  host_name TEXT NOT NULL,
  host_wallet_address TEXT,
  host_token TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'ended')) DEFAULT 'active',
  created_at INTEGER NOT NULL,
  ended_at INTEGER
);

CREATE TABLE participants (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id),
  display_name TEXT NOT NULL,
  wallet_mode TEXT NOT NULL CHECK (wallet_mode IN ('ccc_bridge', 'guest_pool', 'byon_rpc')),
  ckb_address TEXT,
  fiber_node_id TEXT NOT NULL,
  pool_slot TEXT,               -- e.g. 'fnn-pool-1' (NULL for BYON)
  byon_rpc_url TEXT,            -- only when wallet_mode = 'byon_rpc'
  session_token TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('paying', 'grace_warning', 'left')) DEFAULT 'paying',
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  joined_at INTEGER NOT NULL,
  left_at INTEGER,
  last_heartbeat_at INTEGER NOT NULL
);

CREATE TABLE payment_ticks (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id),
  participant_id TEXT NOT NULL REFERENCES participants(id),
  tick_number INTEGER NOT NULL,
  active_divisor INTEGER NOT NULL,
  amount_shannons INTEGER NOT NULL,
  invoice_address TEXT NOT NULL,
  payment_hash TEXT NOT NULL,
  payment_preimage TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
  error_message TEXT,
  latency_ms INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE ai_messages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id),
  sender_participant_id TEXT,   -- NULL if sent by Host or Assistant
  sender_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_participants_room ON participants(room_id, status);
CREATE INDEX idx_ticks_room ON payment_ticks(room_id, created_at);
CREATE INDEX idx_ticks_participant ON payment_ticks(participant_id, created_at);
CREATE INDEX idx_ai_room ON ai_messages(room_id, created_at);
```

---

## 5. REST API & WebSocket Specification

### REST Endpoints (`/api`)
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Server + live Fiber cluster health (`host_node_id`, `available_pool_slots`, `ready_channels`). |
| `POST` | `/api/rooms` | Create a new LiveSplit room. Returns `{ room, hostToken, joinUrl }`. |
| `GET` | `/api/rooms/:id` | Public room metadata (hides gated resource URL/notes until authenticated as active payer/host). |
| `POST` | `/api/rooms/:id/join` | Validate password & capacity, allocate Fiber pool slot (or verify BYON RPC), return `{ participant, sessionToken }`. |
| `POST` | `/api/rooms/:id/leave` | Immediately mark participant `left`, stop future ticks, release Fiber pool slot. |
| `PATCH` | `/api/rooms/:id/settings` | Host-only (`x-host-token`): toggle `includeHostInSplit`. |
| `POST` | `/api/rooms/:id/kick` | Host-only: remove a participant and release their slot. |
| `POST` | `/api/rooms/:id/end` | Host-only: end session, stop tick engine, release all slots. |
| `POST` | `/api/rooms/:id/pay-instant` | **Instant Bill Split:** Executes 1 real Fiber `new_invoice` → `send_payment` (~230ms) for the participant's exact equal share, records cryptographic tick, immediately releases pool slot, broadcasts `tick_settled`, and auto-completes room when all expected shares are paid. |
| `POST` | `/api/rooms/:id/ai` | **Payment-Gated:** Verifies caller is Host or `paying` participant with recent settled tick → calls LLM → broadcasts message via WS. |
| `GET` | `/api/receipts/:roomId` | Full verifiable session summary + participant totals + every `payment_tick` (`invoice`, `payment_hash`, `preimage`). |

### WebSocket Protocol (`wss://<api-domain>/ws?roomId=...&token=...`)
- **Client → Server:**
  - `{ type: "heartbeat", timestamp: number }` (sent every 3 seconds)
- **Server → Client:**
  - `{ type: "room_snapshot", room, participants, recentTicks, aiMessages, gatedResource }`
  - `{ type: "participant_joined", participant, liveSplit }`
  - `{ type: "participant_updated", participant, liveSplit }` (e.g., `grace_warning`)
  - `{ type: "participant_left", participantId, reason, liveSplit }`
  - `{ type: "tick_settled", tick, totals, liveSplit }` (triggers live emerald/cyan pulse animation!)
  - `{ type: "tick_failed", participantId, consecutiveFailures, error }`
  - `{ type: "ai_message", message }`
  - `{ type: "room_ended", receiptUrl, summary }`

---

## 6. 5-Second Billing Tick Engine & Edge-Case Invariants

1. **Single-Flight Tick Lock:** Each active room runs a 5-second interval guarded by an in-memory `isTicking` boolean so slow network calls can never cause overlapping double-billing.
2. **Minimum Shannon Floor:** Enforce a minimum tick amount (e.g., `>= 1,000,000 Shannons` = `0.01 CKB` per 5s tick) so Fiber HTLC dust limits are never violated.
3. **Heartbeat Sweep (Every 2s):** Any participant with `Date.now() - last_heartbeat_at > 10_000` is transitioned to `left (disconnected)`, their pool slot is immediately freed, and `participant_left` is broadcast.
4. **Failure Grace:**
   - Failure #1 → `consecutive_failures = 1`, status = `grace_warning`, broadcast `tick_failed`.
   - Success on next tick → reset `consecutive_failures = 0`, status = `paying`.
   - Failure #2 → auto-remove (`status = 'left'`), release pool slot, lock AI access, rebalance on next tick.
5. **Channel Pool Recycling:** On server boot, any stale `paying` participants from a prior crash are cleanly closed and all 5 Fiber pool slots are synced with `list_channels` to verify live `CHANNEL_READY` status and balance.

---

## 7. Security & Deployment Architecture

- **VPS (Docker Compose):**
  - `fnn-host` and `fnn-pool-1..5` expose P2P ports (`8228+`) only if needed, and keep RPC ports (`8227`) **strictly on the internal Docker bridge network** (`fiber-net`)—unreachable from the public internet.
  - `server` container connects to `http://fnn-host:8227` and `http://fnn-pool-N:8227` internally.
  - `caddy` terminates automatic Let's Encrypt HTTPS/WSS for `api.livesplit.<domain>` and proxies to `server:4000`.
- **Frontend (Vercel):**
  - Next.js App Router deployed to Vercel with `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` pointing to Caddy HTTPS/WSS.
  - `@ckb-ccc/connector-react` wrapped in a `"use client"` `Providers.tsx` component.
- **Secrets Management:** `FIBER_SECRET_KEY_PASSWORD`, `LLM_API_KEY`, and CKB private keys stored only in `.env` / mounted volume on the VPS, never committed to git.
