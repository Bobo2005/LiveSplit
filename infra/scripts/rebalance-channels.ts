import "dotenv/config";
import { formatCkb, hexToShannons } from "../../packages/shared/src/index.js";
import {
  FiberRpcClient,
  isChannelReady,
} from "../../apps/server/src/fiber/FiberRpcClient.js";

/**
 * LiveSplit L2 Channel Rebalancer
 *
 * Inspects fnn-pool-1..5 channels. Whenever a pool node's local_balance drops below
 * 20% of total channel capacity (or when --force is passed and remote_balance >= 1 CKB),
 * creates a real Fiber testnet invoice on fnn-pool-N and pays it from fnn-host over
 * the exact same open payment channel (instant L2 rebalance, zero L1 fees!).
 */
async function main() {
  const force = process.argv.includes("--force");
  const hostRpcUrl = process.env.FIBER_HOST_RPC_URL ?? "http://127.0.0.1:8227";
  const poolRpcUrls = (
    process.env.FIBER_POOL_RPC_URLS ??
    "http://127.0.0.1:8237,http://127.0.0.1:8247,http://127.0.0.1:8257,http://127.0.0.1:8267,http://127.0.0.1:8277"
  )
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);

  const hostClient = new FiberRpcClient(hostRpcUrl);
  const hostInfo = await hostClient.nodeInfo();
  const hostKey = hostInfo.pubkey ?? hostInfo.node_id;

  console.log("=== LiveSplit — L2 Fiber Channel Rebalancer ===");
  console.log(`Host: ${hostKey} | Mode: ${force ? "FORCE" : "AUTO (<20% threshold)"}\n`);

  const rows: Array<{
    node: string;
    localBefore: string;
    remoteBefore: string;
    action: string;
    rebalancedCkb: string;
  }> = [];

  for (let i = 0; i < poolRpcUrls.length; i++) {
    const slotName = `fnn-pool-${i + 1}`;
    const poolClient = new FiberRpcClient(poolRpcUrls[i]);

    try {
      const channels = await poolClient.listChannels(false);
      const ready = channels.find((c) => isChannelReady(c));
      if (!ready) {
        rows.push({
          node: slotName,
          localBefore: "0.00 CKB",
          remoteBefore: "0.00 CKB",
          action: "NO READY CHANNEL",
          rebalancedCkb: "-",
        });
        continue;
      }

      const local = ready.local_balance ? hexToShannons(ready.local_balance) : 0n;
      const remote = ready.remote_balance ? hexToShannons(ready.remote_balance) : 0n;
      const total = local + remote;
      const pct = total > 0n ? Number((local * 100n) / total) : 0;

      // Rebalance when local < 20% of capacity, or --force when remote >= 1 CKB
      const needsRebalance =
        (pct < 20 && remote > 100_000_000n) ||
        (force && remote >= 100_000_000n);

      if (!needsRebalance) {
        rows.push({
          node: slotName,
          localBefore: formatCkb(local),
          remoteBefore: formatCkb(remote),
          action: `OK (${pct}% local)`,
          rebalancedCkb: "0.00 CKB",
        });
        continue;
      }

      // Push 90% of remote balance back from fnn-host -> fnn-pool-N over L2
      const rebalanceAmount = (remote * 90n) / 100n;
      const invoice = await poolClient.newInvoice({
        amountShannons: rebalanceAmount,
        description: `LiveSplit L2 rebalance -> ${slotName}`,
        expirySeconds: 60,
      });

      const res = await hostClient.sendPaymentAndConfirm(
        invoice.invoiceAddress,
        5_000
      );

      rows.push({
        node: slotName,
        localBefore: formatCkb(local),
        remoteBefore: formatCkb(remote),
        action: res.status === "Success" ? `REBALANCED (${res.latencyMs}ms)` : `FAILED: ${res.error}`,
        rebalancedCkb: res.status === "Success" ? formatCkb(rebalanceAmount) : "0.00 CKB",
      });
    } catch (err) {
      rows.push({
        node: slotName,
        localBefore: "-",
        remoteBefore: "-",
        action: `ERR: ${(err as Error).message}`,
        rebalancedCkb: "-",
      });
    }
  }

  console.table(rows);
}

main().catch((err) => {
  console.error("Rebalance script failed:", err);
  process.exit(1);
});
