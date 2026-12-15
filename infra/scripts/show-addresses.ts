import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ccc } from "@ckb-ccc/core";
import { formatCkb } from "../../packages/shared/src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_ROOT = path.resolve(__dirname, "..", "fiber-data");

interface NodeInfoResult {
  pubkey?: string;
  node_id?: string;
  default_funding_lock_script?: {
    code_hash: string;
    hash_type: "type" | "data" | "data1" | "data2";
    args: string;
  };
}

async function fetchNodeInfo(rpcUrl: string): Promise<NodeInfoResult | null> {
  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: 1, jsonrpc: "2.0", method: "node_info", params: [] }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: NodeInfoResult };
    return data.result ?? null;
  } catch {
    return null;
  }
}

async function main() {
  const hostRpcUrl = process.env.FIBER_HOST_RPC_URL ?? "http://127.0.0.1:8227";
  const poolRpcUrls = (
    process.env.FIBER_POOL_RPC_URLS ??
    "http://127.0.0.1:8237,http://127.0.0.1:8247,http://127.0.0.1:8257,http://127.0.0.1:8267,http://127.0.0.1:8277"
  )
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);

  const targets = [
    { name: "fnn-host", url: hostRpcUrl },
    ...poolRpcUrls.map((url, i) => ({ name: `fnn-pool-${i + 1}`, url })),
  ];

  const client = new ccc.ClientPublicTestnet();
  console.log("=== LiveSplit Fiber Nodes — CKB Pudge Testnet Funding Addresses ===\n");

  const rows: Array<{
    node: string;
    address: string;
    onChainBalance: string;
    status: string;
  }> = [];

  for (const target of targets) {
    let lockScript: ccc.Script | null = null;

    // 1. Prefer live node_info default_funding_lock_script (works even after fnn encrypts ckb/key)
    const info = await fetchNodeInfo(target.url);
    if (info?.default_funding_lock_script) {
      const s = info.default_funding_lock_script;
      lockScript = ccc.Script.from({
        codeHash: s.code_hash,
        hashType: s.hash_type,
        args: s.args,
      });
    } else {
      // 2. Fallback: unencrypted 64-char hex ckb/key (before first fnn boot)
      const keyPath = path.join(DATA_ROOT, target.name, "ckb", "key");
      if (fs.existsSync(keyPath)) {
        const raw = fs.readFileSync(keyPath, "utf8").trim().replace(/^0x/, "");
        if (/^[0-9a-fA-F]{64}$/.test(raw)) {
          const signer = new ccc.SignerCkbPrivateKey(client, `0x${raw}`);
          const addrObj = await signer.getRecommendedAddressObj();
          lockScript = addrObj.script;
        }
      }
    }

    if (!lockScript) {
      rows.push({
        node: target.name,
        address: "(start Docker node to read address)",
        onChainBalance: "-",
        status: "NODE OFFLINE",
      });
      continue;
    }

    const address = ccc.Address.fromScript(lockScript, client).toString();
    let balanceStr = "RPC error";
    let status = "CHECK";
    try {
      const balance = await client.getBalanceSingle(lockScript);
      balanceStr = formatCkb(balance, 2);
      const minRequired = target.name === "fnn-host" ? 500_00000000n : 5_200_00000000n;
      status = balance >= minRequired ? "READY" : "NEEDS FAUCET";
    } catch {
      status = "RPC ERR";
    }

    rows.push({ node: target.name, address, onChainBalance: balanceStr, status });
  }

  console.table(rows);
  console.log("\nClaim free testnet CKB at: https://faucet.nervos.org/");
  console.log(
    "Recommended funding: >= 500 CKB for fnn-host, >= 5,500 CKB for each fnn-pool-1..5 (for 5,000 CKB channels + fees).\n"
  );
}

main().catch((err) => {
  console.error("Failed to derive addresses:", err);
  process.exit(1);
});
