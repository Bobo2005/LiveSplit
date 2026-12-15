import "dotenv/config";
import { formatCkb, hexToShannons } from "../../packages/shared/src/index.js";

interface RpcResponse<T> {
  result?: T;
  error?: { code: number; message: string };
}

interface NodeInfoResult {
  pubkey?: string;
  node_id?: string;
  version?: string;
}

interface ChannelInfo {
  channel_id: string;
  state?: { state_name?: string } | string;
  local_balance?: string;
  remote_balance?: string;
}

async function rpc<T>(url: string, method: string, params: unknown[] = []): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as RpcResponse<T>;
  if (data.error) throw new Error(data.error.message);
  return data.result as T;
}

function stateName(ch: ChannelInfo): string {
  if (!ch.state) return "UNKNOWN";
  return typeof ch.state === "string" ? ch.state : ch.state.state_name ?? "UNKNOWN";
}

function isChannelReady(state: string): boolean {
  return state.toUpperCase().replace(/_/g, "") === "CHANNELREADY";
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
    ...poolRpcUrls.map((url, idx) => ({ name: `fnn-pool-${idx + 1}`, url })),
  ];

  const rows: Array<{
    node: string;
    rpc: string;
    reachable: string;
    pubkey: string;
    readyChannels: number;
    totalChannels: number;
    localBalance: string;
    remoteBalance: string;
  }> = [];

  let healthyNodes = 0;
  let readyPoolNodes = 0;

  for (const t of targets) {
    try {
      const info = await rpc<NodeInfoResult>(t.url, "node_info");
      const listed = await rpc<{ channels: ChannelInfo[] }>(t.url, "list_channels", [
        { include_closed: false },
      ]);
      const channels = listed.channels ?? [];
      const ready = channels.filter((c) => isChannelReady(stateName(c)));

      const totalLocal = ready.reduce(
        (acc, c) => acc + (c.local_balance ? hexToShannons(c.local_balance) : 0n),
        0n
      );
      const totalRemote = ready.reduce(
        (acc, c) => acc + (c.remote_balance ? hexToShannons(c.remote_balance) : 0n),
        0n
      );

      healthyNodes++;
      if (t.name !== "fnn-host" && ready.length > 0) {
        readyPoolNodes++;
      }

      const key = info.pubkey ?? info.node_id ?? "(unknown)";
      rows.push({
        node: t.name,
        rpc: t.url,
        reachable: "YES",
        pubkey: `${key.slice(0, 14)}...`,
        readyChannels: ready.length,
        totalChannels: channels.length,
        localBalance: formatCkb(totalLocal),
        remoteBalance: formatCkb(totalRemote),
      });
    } catch (err) {
      rows.push({
        node: t.name,
        rpc: t.url,
        reachable: `NO (${(err as Error).message})`,
        pubkey: "-",
        readyChannels: 0,
        totalChannels: 0,
        localBalance: "0.00 CKB",
        remoteBalance: "0.00 CKB",
      });
    }
  }

  console.log("=== LiveSplit Fiber Testnet Cluster Health ===\n");
  console.table(rows);

  if (healthyNodes === targets.length && readyPoolNodes === poolRpcUrls.length) {
    console.log(
      `\nCLUSTER HEALTHY: ${healthyNodes}/${targets.length} nodes online, ${readyPoolNodes}/${poolRpcUrls.length} pool channels CHANNEL_READY.`
    );
    process.exit(0);
  } else {
    console.log(
      `\nCLUSTER NOT READY YET: ${healthyNodes}/${targets.length} nodes online, ${readyPoolNodes}/${poolRpcUrls.length} pool channels CHANNEL_READY.`
    );
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("check-health failed:", err);
  process.exit(1);
});
