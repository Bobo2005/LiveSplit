import "dotenv/config";
import { CKB_TO_SHANNONS, formatCkb } from "../../packages/shared/src/index.js";
import {
  FiberRpcClient,
  verifyPreimage,
} from "../../apps/server/src/fiber/FiberRpcClient.js";

async function main() {
  const hostRpcUrl = process.env.FIBER_HOST_RPC_URL ?? "http://127.0.0.1:8227";
  const poolRpcUrls = (
    process.env.FIBER_POOL_RPC_URLS ?? "http://127.0.0.1:8237"
  )
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);

  const payerRpcUrl = poolRpcUrls[0];
  const amountShannons = CKB_TO_SHANNONS; // 1 CKB (0x5f5e100)

  console.log("=== LiveSplit — Real Fiber Testnet (Fibt) Payment Smoke Test ===");
  console.log(`Receiver (fnn-host):  ${hostRpcUrl}`);
  console.log(`Payer (fnn-pool-1):   ${payerRpcUrl}`);
  console.log(`Amount:               ${formatCkb(amountShannons)} (0x5f5e100)\n`);

  const hostClient = new FiberRpcClient(hostRpcUrl);
  const payerClient = new FiberRpcClient(payerRpcUrl);

  // 1. Issue real Fiber testnet invoice on fnn-host
  const invoice = await hostClient.newInvoice({
    amountShannons,
    description: "LiveSplit Phase 4 smoke test (1 CKB)",
    expirySeconds: 60,
  });

  console.log(`1. Invoice created on fnn-host:`);
  console.log(`   invoice_address:  ${invoice.invoiceAddress.slice(0, 48)}...`);
  console.log(`   payment_hash:     ${invoice.paymentHash}`);
  console.log(`   payment_preimage: ${invoice.paymentPreimage}\n`);

  // 2. Pay invoice from fnn-pool-1 and confirm settlement
  const settlement = await payerClient.sendPaymentAndConfirm(
    invoice.invoiceAddress,
    5_000
  );

  console.log(`2. Payment settled from fnn-pool-1:`);
  console.log(`   status:           ${settlement.status}`);
  console.log(`   payment_hash:     ${settlement.paymentHash}`);
  console.log(`   fee:              ${settlement.fee}`);
  console.log(`   latency:          ${settlement.latencyMs}ms\n`);

  if (settlement.status !== "Success") {
    console.error(`SMOKE TEST FAILED: ${settlement.error}`);
    process.exit(1);
  }

  // 3. Cryptographic SHA-256 verification
  const valid = verifyPreimage(invoice.paymentPreimage, settlement.paymentHash);
  if (!valid) {
    console.error("CRYPTOGRAPHIC VERIFICATION FAILED: SHA256(preimage) !== payment_hash");
    process.exit(1);
  }

  console.log("VERIFIED: SHA256(preimage) === payment_hash");
}

main().catch((err) => {
  console.error("Smoke test error:", err);
  process.exit(1);
});
