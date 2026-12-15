# LiveSplit Infrastructure (6-Node Fiber Testnet Cluster)

LiveSplit self-hosts 6 real **Fiber Network Nodes (`fnn`)** on CKB Pudge Testnet (`Fibt`) because there is no shared public LSP service for the hackathon:

| Service | Role | Container RPC | Local Dev Loopback RPC |
|---|---|---|---|
| `fnn-host` | Session Host Receiver (`new_invoice`) | `fnn-host:8227` | `127.0.0.1:8227` |
| `fnn-pool-1` | Participant Slot 1 (`send_payment`) | `fnn-pool-1:8227` | `127.0.0.1:8237` |
| `fnn-pool-2` | Participant Slot 2 (`send_payment`) | `fnn-pool-2:8227` | `127.0.0.1:8247` |
| `fnn-pool-3` | Participant Slot 3 (`send_payment`) | `fnn-pool-3:8227` | `127.0.0.1:8257` |
| `fnn-pool-4` | Participant Slot 4 (`send_payment`) | `fnn-pool-4:8227` | `127.0.0.1:8267` |
| `fnn-pool-5` | Participant Slot 5 (`send_payment`) | `fnn-pool-5:8227` | `127.0.0.1:8277` |

> **Security:** All JSON-RPC ports (`8227`) are strictly bound to `127.0.0.1` in local dev and internal-only (`fiber-net`) in production. Never expose `8227` to `0.0.0.0`.

---

## Step-by-Step Setup & Funding Runbook (Phase 3)

### 1. Initialize Keys & `.env`
```bash
# Copy environment template and set FIBER_SECRET_KEY_PASSWORD
cp .env.example .env

# Generate 6 CKB testnet private keys (infra/fiber-data/<node>/ckb/key)
# Linux / macOS / VPS:
bash infra/scripts/init-keys.sh
# Windows PowerShell:
.\infra\scripts\init-keys.ps1
```

### 2. Show All 6 CKB Testnet Funding Addresses & Claim Faucet CKB
Run:
```bash
npm run fiber:addresses
```
This derives the exact CKB Pudge testnet address (`ckt1...`) for each of the 6 nodes and checks its live on-chain balance.
1. Open the **Nervos Pudge Testnet Faucet**: https://faucet.nervos.org/
2. Claim testnet CKB to each of the 6 addresses:
   - `fnn-host`: at least **500 CKB** (for commitment lock reserve + fees)
   - `fnn-pool-1` .. `fnn-pool-5`: at least **5,500 CKB each** (enough to open a `5,000 CKB` channel + 99 CKB commitment reserve + L1 fees)
3. Re-run `npm run fiber:addresses` until all 6 nodes show `READY`.

### 3. Boot the 6-Node Fiber Testnet Cluster
```bash
docker compose --env-file .env -f infra/docker-compose.yml config --quiet
docker compose --env-file .env -f infra/docker-compose.yml up -d
docker compose --env-file .env -f infra/docker-compose.yml ps
```

### 4. Connect Peers & Open Real CKB Testnet Channels
```bash
# Default opens 5,000 CKB channels from fnn-pool-1..5 -> fnn-host
# Override with CHANNEL_FUNDING_CKB=2000 if desired
npm run fiber:open-channels
```
This script connects each pool node to `fnn-host`, opens a CKB testnet channel if none exists, and polls until all 5 channels confirm on CKB Pudge testnet as `CHANNEL_READY`.

### 5. Verify Cluster Health (Phase 3 Verification Gate)
```bash
npm run fiber:health
```
Exit code `0` confirms all 6 nodes are reachable and all 5 pool channels are `CHANNEL_READY` with live CKB balances.
