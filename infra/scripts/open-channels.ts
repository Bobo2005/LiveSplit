import "dotenv/config";
import {
  ckbToShannons,
  formatCkb,
  hexToShannons,
  shannonsToHex,
} from "../../packages/shared/src/index.js";

interface RpcResponse<T> {
  id: number;
  jsonrpc: string;
  result?: T;
  error?: { code: number; message: string; data?: unknown };
}

interface NodeInfoResult {
  version?: string;
  pubkey?: string;
  node_id?: string;
  addresses?: string[];
  channel_count?: string | number;
  peers_count?: string | number;
}

interface ChannelInfo {
  channel_id: string;
  pubkey?: string;
  peer_id?: string;
  state?: { state_name?: string } | string;
  local_balance?: string;
  remote_balance?: string;
  enabled?: boolean;
}

let rpcSeq = 1;

async function fiberRpc<T>(
  rpcUrl: string,
  method: string,
  params: unknown[] = []
): Promise<T> {
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: rpcSeq++,
      jsonrpc: "2.0",
      method,
      params,
    }),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} calling ${method} on ${rpcUrl}`);
  }

  const payload = (await res.json()) as RpcResponse<T>;
  if (payload.error) {
    throw new Error(
      `RPC ${method} on ${rpcUrl} failed (${payload.error.code}): ${payload.error.message}`
    );
  }
  return payload.result as T;
}

function getChannelStateName(ch: ChannelInfo): string {
  if (!ch.state) return "UNKNOWN";
  return typeof ch.state === "string" ? ch.state : ch.state.state_name ?? "UNKNOWN";
}

function isChannelReady(state: string): boolean {
  return state.toUpperCase().replace(/_/g, "") === "CHANNELREADY";
}

function getNodeKey(info: NodeInfoResult): string {
  const key = info.pubkey ?? info.node_id;
  if (!key) {
    throw new Error(`node_info did not return pubkey or node_id: ${JSON.stringify(info)}`);
  }
  return key;
}

function buildDockerHostMultiaddr(hostInfo: NodeInfoResult): string {
  const firstAddr = hostInfo.addresses?.[0] ?? "";
  const p2pMatch = firstAddr.match(/\/p2p\/([^/]+)$/);
  if (p2pMatch) {
    return `/dns4/fnn-host/tcp/8228/p2p/${p2pMatch[1]}`;
  }
  return "/dns4/fnn-host/tcp/8228";
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

  const fundingCkb = Number(process.env.CHANNEL_FUNDING_CKB ?? "5000");
  const fundingHex = shannonsToHex(ckbToShannons(fundingCkb));

  console.log("=== LiveSplit — Open Real Fiber Testnet Channels ===");
  console.log(`Host RPC: ${hostRpcUrl}`);
  console.log(`Pool Nodes: ${poolRpcUrls.length}`);
  console.log(`Funding per channel: ${fundingCkb} CKB (${fundingHex})\n`);

  // 1. Inspect fnn-host
  const hostInfo = await fiberRpc<NodeInfoResult>(hostRpcUrl, "node_info");
  const hostKey = getNodeKey(hostInfo);
  const hostDockerAddr = buildDockerHostMultiaddr(hostInfo);

  console.log(`[fnn-host] key=${hostKey}`);
  console.log(`[fnn-host] docker multiaddr=${hostDockerAddr}\n`);

  // 2. Inspect, connect_peer, and open_channel for each pool node
  for (let i = 0; i < poolRpcUrls.length; i++) {
    const poolName = `fnn-pool-${i + 1}`;
    const poolUrl = poolRpcUrls[i];

    const poolInfo = await fiberRpc<NodeInfoResult>(poolUrl, "node_info");
    const poolKey = getNodeKey(poolInfo);
    console.log(`[${poolName}] key=${poolKey} (${poolUrl})`);

    // Connect peer to fnn-host
    try {
      await fiberRpc(poolUrl, "connect_peer", [
        { address: hostDockerAddr, save: true },
      ]);
      console.log(`  -> connect_peer to fnn-host succeeded`);
    } catch (err) {
      try {
        await fiberRpc(poolUrl, "connect_peer", [
          { pubkey: hostKey, address: hostDockerAddr, save: true },
        ]);
        console.log(`  -> connect_peer (pubkey+address) to fnn-host succeeded`);
      } catch (err2) {
        console.warn(`  -> connect_peer warning: ${(err2 as Error).message}`);
      }
    }

    // Give P2P handshake time to exchange Init features
    await sleep(2_500);

    // Check existing channels
    const listed = await fiberRpc<{ channels: ChannelInfo[] }>(
      poolUrl,
      "list_channels",
      [{ include_closed: false }]
    );
    const channels = listed.channels ?? [];
    const existing = channels.find(
      (c) => (c.pubkey ?? c.peer_id) === hostKey || channels.length > 0
    );

    if (existing) {
      console.log(
        `  -> Channel already exists: ${existing.channel_id} (${getChannelStateName(existing)})`
      );
      continue;
    }

    // Open new channel with fnn-host (retry if peer Init handshake is still finishing)
    console.log(`  -> Opening ${fundingCkb} CKB channel to fnn-host...`);
    let openedOk = false;
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        const opened = await fiberRpc<{ temporary_channel_id?: string }>(
          poolUrl,
          "open_channel",
          [
            {
              pubkey: hostKey,
              funding_amount: fundingHex,
              public: true,
            },
          ]
        );
        console.log(
          `  -> open_channel initiated: temp_id=${opened?.temporary_channel_id ?? "ok"}`
        );
        openedOk = true;
        break;
      } catch (err) {
        const msg = (err as Error).message;
        if (
          msg.includes("Init message") ||
          msg.includes("feature not found") ||
          msg.includes("not connected")
        ) {
          console.log(`  -> Handshake in progress (attempt ${attempt}/5), retrying in 2s...`);
          await sleep(2_000);
          continue;
        }
        console.error(`  -> FAILED to open channel for ${poolName}: ${msg}`);
        break;
      }
    }
    if (!openedOk) {
      console.error(`  -> Could not open channel for ${poolName} after retries.`);
    } else {
      // Wait briefly for funding tx broadcast / confirmation so fnn-host's UTXO change cell settles before next channel
      console.log(`  -> Waiting for ${poolName} channel to reach ChannelReady (or AwaitingChannelReady)...`);
      const stepDeadline = Date.now() + 90_000;
      while (Date.now() < stepDeadline) {
        await sleep(4_000);
        const check = await fiberRpc<{ channels: ChannelInfo[] }>(
          poolUrl,
          "list_channels",
          [{ include_closed: false }]
        );
        const ch = check.channels?.[0];
        if (!ch) continue;
        const st = getChannelStateName(ch);
        console.log(`     [${poolName}] state=${st}`);
        if (isChannelReady(st)) break;
      }
    }
  }

  // 3. Poll until all channels reach CHANNEL_READY (up to 3 minutes for CKB L1 confirmations)
  console.log("\nPolling channels until CHANNEL_READY (CKB testnet L1 confirmations)...");
  const deadline = Date.now() + 180_000;
  let allReady = false;

  while (Date.now() < deadline) {
    const summaryRows: Array<{
      node: string;
      channelId: string;
      state: string;
      localCkb: string;
      remoteCkb: string;
    }> = [];

    let readyCount = 0;

    for (let i = 0; i < poolRpcUrls.length; i++) {
      const poolName = `fnn-pool-${i + 1}`;
      const listed = await fiberRpc<{ channels: ChannelInfo[] }>(
        poolRpcUrls[i],
        "list_channels",
        [{ include_closed: false }]
      );
      const ch = listed.channels?.[0];
      if (!ch) {
        summaryRows.push({
          node: poolName,
          channelId: "(none)",
          state: "NO_CHANNEL",
          localCkb: "0.00 CKB",
          remoteCkb: "0.00 CKB",
        });
        continue;
      }

      const state = getChannelStateName(ch);
      if (isChannelReady(state)) readyCount++;

      summaryRows.push({
        node: poolName,
        channelId: `${ch.channel_id.slice(0, 14)}...`,
        state,
        localCkb: ch.local_balance ? formatCkb(hexToShannons(ch.local_balance)) : "0.00 CKB",
        remoteCkb: ch.remote_balance ? formatCkb(hexToShannons(ch.remote_balance)) : "0.00 CKB",
      });
    }

    console.clear();
    console.log(`=== Channel Status (${readyCount}/${poolRpcUrls.length} READY) ===`);
    console.table(summaryRows);

    if (readyCount === poolRpcUrls.length) {
      allReady = true;
      break;
    }

    await sleep(5_000);
  }

  if (allReady) {
    console.log("\nSUCCESS: All Fiber testnet channels are CHANNEL_READY!");
  } else {
    console.warn(
      "\nTimed out waiting for all channels to confirm. Run `npm run fiber:health` in 1-2 minutes to re-check."
    );
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("open-channels failed:", err);
  process.exit(1);
});
