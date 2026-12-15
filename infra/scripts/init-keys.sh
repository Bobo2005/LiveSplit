#!/usr/bin/env bash
set -euo pipefail

# LiveSplit — Initialize persistent data directories and CKB testnet keys
# for all 6 Fiber Network Nodes (fnn-host + fnn-pool-1..5).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INFRA_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DATA_ROOT="$INFRA_DIR/fiber-data"

NODES=(
  "fnn-host"
  "fnn-pool-1"
  "fnn-pool-2"
  "fnn-pool-3"
  "fnn-pool-4"
  "fnn-pool-5"
)

echo "=== LiveSplit Fiber Testnet Key Initialization ==="
echo "Data root: $DATA_ROOT"
echo ""

for node in "${NODES[@]}"; do
  KEY_DIR="$DATA_ROOT/$node/ckb"
  KEY_FILE="$KEY_DIR/key"
  mkdir -p "$KEY_DIR"

  if [ -f "$KEY_FILE" ]; then
    echo "[SKIP] $node: key already exists at $KEY_FILE"
  else
    # Generate a 32-byte raw hex secp256k1 private key (64 hex chars, no 0x prefix)
    if command -v openssl >/dev/null 2>&1; then
      openssl rand -hex 32 > "$KEY_FILE"
    elif command -v node >/dev/null 2>&1; then
      node -e "console.log(require('crypto').randomBytes(32).toString('hex'))" > "$KEY_FILE"
    else
      echo "[ERROR] Neither openssl nor node is available to generate keys." >&2
      exit 1
    fi
    chmod 600 "$KEY_FILE"
    echo "[CREATED] $node: generated new CKB testnet private key at $KEY_FILE"
  fi
done

echo ""
echo "Next Steps (Phase 3):"
echo "1. Copy .env.example -> .env and set FIBER_SECRET_KEY_PASSWORD."
echo "2. Start the 6-node cluster:"
echo "   docker compose --env-file .env -f infra/docker-compose.yml up -d"
echo "3. Derive/inspect each node's CKB testnet funding address (via fnn logs or ckb-cli)"
echo "   and claim testnet CKB from https://faucet.nervos.org/ for all 6 nodes."
echo "4. Run infra/scripts/open-channels.ts to open CKB testnet channels to fnn-host."
