# LiveSplit — Public VPS Deployment & Bootstrap Guide (Phases 20–21)

> **CRITICAL SECURITY RULE (Fresh VPS Keys):**  
> NEVER copy your local `infra/fiber-data/` directory or your local `.env` password (`change_me_strong_password`) to the public VPS. Always generate **brand-new Fiber node keys** on the VPS with a **fresh cryptographically random `FIBER_SECRET_KEY_PASSWORD`**.

---

## 1. Recommended VPS Specs
- **OS:** Ubuntu 22.04 LTS or Ubuntu 24.04 LTS
- **Size:** 2 vCPU, **4 GB RAM** (comfortably runs 6 `fnn` Fiber nodes + Node.js API + Caddy HTTPS), 40 GB SSD
- **DNS:** Point an `A` record for `api.livesplit.<your-domain>` → your VPS public IPv4 address.

---

## 2. Install Docker, Node.js 24 & Configure UFW Firewall

SSH into your Ubuntu VPS as `root` (or a `sudo` user) and run:

```bash
# 1. System updates & essentials
sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y ca-certificates curl gnupg git ufw openssl

# 2. Install Docker Engine & Docker Compose plugin
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER

# 3. Install Node.js 24 (includes built-in node:sqlite)
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v && docker --version && docker compose version

# 4. Configure UFW Firewall (BLOCK 8227 externally!)
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp     # SSH
sudo ufw allow 80/tcp     # HTTP (Caddy ACME challenge & redirect)
sudo ufw allow 443/tcp    # HTTPS + WSS (Caddy reverse proxy)
sudo ufw allow 8228/tcp   # Fiber P2P (fnn-host)
sudo ufw --force enable
sudo ufw status verbose
```

*(Log out and back in once so your user picks up the `docker` group.)*

---

## 3. Clone Repo & Generate Brand-New Strong Production `.env`

```bash
sudo mkdir -p /opt/livesplit && sudo chown $USER:$USER /opt/livesplit
git clone <YOUR_PRIVATE_REPO_URL> /opt/livesplit
cd /opt/livesplit

# Install dependencies (needed for operational scripts)
npm ci || npm install

# Create production .env from template
cp .env.example .env

# Generate a brand-new 32-byte strong password for FIBER_SECRET_KEY_PASSWORD
STRONG_PASS=$(openssl rand -base64 32)
sed -i "s|FIBER_SECRET_KEY_PASSWORD=.*|FIBER_SECRET_KEY_PASSWORD=${STRONG_PASS}|" .env
sed -i "s|NODE_ENV=.*|NODE_ENV=production|" .env
```

Now open `.env` (`nano .env`) and set:
- `FRONTEND_ORIGIN=https://<your-vercel-domain>.vercel.app`
- `LLM_API_KEY=<your-google-gemini-api-key>`
- `LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`
- `LLM_MODEL=gemini-2.5-flash`

*(Keep `FIBER_SECRET_KEY_PASSWORD` backed up in your password manager — never commit `.env` to git.)*

---

## 4. Generate 6 Fresh CKB Testnet Keys on the VPS

```bash
bash infra/scripts/init-keys.sh
```
This creates 6 brand-new private keys inside `infra/fiber-data/<node>/ckb/key` with `chmod 600`.

---

## 5. Boot the 6 Fiber Nodes, Fund via Pudge Faucet & Open Channels

```bash
# 1. Start the 6 Fiber testnet nodes (loopback RPC for initial setup)
docker compose --env-file .env -f infra/docker-compose.yml up -d

# 2. Wait ~5 seconds, then print all 6 fresh VPS ckt1... funding addresses
npm run fiber:addresses
```

1. Open **Nervos Pudge Testnet Faucet**: https://faucet.nervos.org/
2. Claim free testnet CKB for all 6 fresh VPS `ckt1...` addresses (`>= 500 CKB` for `fnn-host`, `>= 5,500 CKB` each for `fnn-pool-1..5`).
3. Re-run `npm run fiber:addresses` until all 6 nodes show `READY`.
4. Open all 5 real CKB testnet channels (`5,000 CKB` each) and verify:

```bash
# Connect peers & open 5,000 CKB channels to fnn-host
npm run fiber:open-channels

# Phase 20 Verification Gate — must show 6/6 online & 5/5 ChannelReady
npm run fiber:health

# Verify a real 1 CKB payment settles with SHA-256 preimage proof
npm run fiber:smoke-test
```

**Phase 20 Verification Gate:**
- `npm run fiber:health` exits `0` (`6/6 nodes online, 5/5 pool channels CHANNEL_READY`)
- `npm run fiber:smoke-test` prints `VERIFIED: SHA256(preimage) === payment_hash`

---

## 6. Switch to Full Production Stack (Phase 21)

1. Add `API_DOMAIN=api.livesplit.<your-domain>` to your VPS `.env` file.
2. Stop the temporary setup compose stack and launch the full production stack (no host RPC bindings, automatic Let's Encrypt HTTPS + WSS via Caddy):

```bash
cd /opt/livesplit
docker compose --env-file .env -f infra/docker-compose.yml down
docker compose --env-file .env -f infra/docker-compose.prod.yml up -d --build
docker compose --env-file .env -f infra/docker-compose.prod.yml ps
```

3. Verify the **Phase 21 Verification Gate**:
```bash
# Must return {"ok":true,"readyChannels":5,"availableSlots":5,...} over HTTPS
curl -s https://api.livesplit.<your-domain>/api/health

# From an external machine, verify port 8227 is completely blocked (connection refused/timeout)
curl --max-time 3 http://<YOUR_VPS_IP>:8227
```

4. Schedule the **30-Minute L2 Channel Rebalance Cron** on the VPS so `fnn-pool-1..5` stay infinitely liquid from `fnn-host` over L2 (zero L1 fees):

```bash
crontab -e
```
Add this line (runs inside Docker on private `fiber-net` every 30 minutes):
```cron
*/30 * * * * docker run --rm --network infra_fiber-net -v /opt/livesplit:/app -w /app -e FIBER_HOST_RPC_URL=http://172.28.0.10:8227 -e FIBER_POOL_RPC_URLS=http://172.28.0.11:8227,http://172.28.0.12:8227,http://172.28.0.13:8227,http://172.28.0.14:8227,http://172.28.0.15:8227 node:24-alpine npm run fiber:rebalance >> /var/log/livesplit-rebalance.log 2>&1
```

---

## 7. Deploy Next.js Frontend to Vercel (Phase 22)

1. Push your repository to GitHub (private repo is fine for Vercel & hackathon judge access).
2. In **Vercel Dashboard → Add New Project**, import your repository:
   - **Root Directory:** `apps/web` *(uses `apps/web/vercel.json` to install & build `@livesplit/shared` + `@livesplit/web` cleanly)*
   - **Framework Preset:** Next.js
3. Add these **3 Production Environment Variables** in Vercel:
   - `NEXT_PUBLIC_API_URL` = `https://api.livesplit.<your-domain>`
   - `NEXT_PUBLIC_WS_URL` = `wss://api.livesplit.<your-domain>/ws`
   - `NEXT_PUBLIC_CKB_USD_RATE` = `0.01`
4. Click **Deploy** and copy your live production URL (e.g., `https://livesplit.vercel.app`).
5. On your VPS, update `FRONTEND_ORIGIN` in `/opt/livesplit/.env` to match your exact Vercel URL (or comma-separated list if using a custom domain too) and restart only the `server` container:
   ```bash
   sed -i "s|FRONTEND_ORIGIN=.*|FRONTEND_ORIGIN=https://livesplit.vercel.app|" /opt/livesplit/.env
   docker compose --env-file /opt/livesplit/.env -f /opt/livesplit/infra/docker-compose.prod.yml up -d server
   ```
6. **Phase 22 Verification Gate:** Open your Vercel URL → confirm the Navbar & Landing Page Telemetry Card show **`5/5 Ready`** Fiber testnet channels over HTTPS/WSS with zero CORS or mixed-content errors in DevTools!
