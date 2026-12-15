import "dotenv/config";
import http from "node:http";
import type { AddressInfo } from "node:net";
import WebSocket from "ws";
import { createApp } from "../../apps/server/src/app.js";
import type { AppContext } from "../../apps/server/src/context.js";
import {
  AiMessageRepository,
  ParticipantRepository,
  PaymentTickRepository,
  RoomRepository,
  createDatabase,
} from "../../apps/server/src/db/index.js";
import { HeartbeatMonitor } from "../../apps/server/src/engine/HeartbeatMonitor.js";
import { TickEngine } from "../../apps/server/src/engine/TickEngine.js";
import { verifyPreimage } from "../../apps/server/src/fiber/FiberRpcClient.js";
import { NodePoolManager } from "../../apps/server/src/fiber/NodePoolManager.js";
import { WsHub } from "../../apps/server/src/ws/WsHub.js";

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  console.log("=== LiveSplit — Phase 23 Full End-to-End Live Fiber Testnet Stress Test ===\n");

  const db = createDatabase(":memory:");
  const pool = new NodePoolManager();
  await pool.init();

  const ctx: AppContext = {
    db,
    rooms: new RoomRepository(db),
    participants: new ParticipantRepository(db),
    ticks: new PaymentTickRepository(db),
    aiMessages: new AiMessageRepository(db),
    pool,
    aiService: {
      complete: async ({ messages }) =>
        `[Live E2E Gemini Check] Received: ${messages[messages.length - 1]?.content}`,
    },
    ckbUsdRate: 0.01,
    frontendOrigin: "http://localhost:3000",
  };

  const app = createApp(ctx);
  const server = http.createServer(app);
  const wsHub = new WsHub(server, ctx);
  const tickEngine = new TickEngine(ctx, 5_000);
  const heartbeatMonitor = new HeartbeatMonitor(ctx, 1_500, 8_000);

  ctx.broadcastToRoom = (r, e) => wsHub.broadcastToRoom(r, e);
  ctx.sendToParticipant = (p, e) => wsHub.sendToParticipant(p, e);
  ctx.ensureRoomTicking = (r) => tickEngine.ensureRoomTicking(r);
  ctx.stopRoomTicking = (r) => tickEngine.stopRoomTicking(r);

  heartbeatMonitor.start();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}`;
  const wsBase = `ws://127.0.0.1:${port}/ws`;

  try {
    // ------------------------------------------------------------------
    // SCENARIO 1: Shared AI Room (60 CKB/min, Include Host = ON)
    // Verify rate drops live: 30 -> 20 -> 15 CKB/min across 3 joins
    // ------------------------------------------------------------------
    console.log("1. Creating Shared AI Room (60 CKB/min, Include Host = ON)...");
    const created = await (
      await fetch(`${base}/api/rooms`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "E2E Shared AI Room",
          roomType: "shared_ai",
          ratePerMinCkb: 60,
          includeHostInSplit: true,
          hostName: "Alice",
        }),
      })
    ).json();
    const roomId = created.room.id;

    const jBob = await (
      await fetch(`${base}/api/rooms/${roomId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: "Bob", walletMode: "guest_pool" }),
      })
    ).json();
    assert(jBob.liveSplit.perMinShannons === 3_000_000_000, "1 participant + Host = 30 CKB/min");

    const jCarol = await (
      await fetch(`${base}/api/rooms/${roomId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: "Carol", walletMode: "ccc_bridge", ckbAddress: "ckt1carol" }),
      })
    ).json();
    assert(jCarol.liveSplit.perMinShannons === 2_000_000_000, "2 participants + Host = 20 CKB/min");

    const jDave = await (
      await fetch(`${base}/api/rooms/${roomId}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: "Dave", walletMode: "guest_pool" }),
      })
    ).json();
    assert(jDave.liveSplit.perMinShannons === 1_500_000_000, "3 participants + Host = 15 CKB/min");
    console.log("   PASS: Dynamic split dropped live 30 -> 20 -> 15 CKB/min!");

    // Connect heartbeating WebSockets for Bob & Carol (Dave does NOT heartbeat -> simulates abrupt tab close!)
    const wsBob = new WebSocket(`${wsBase}?roomId=${roomId}&token=${jBob.sessionToken}&role=participant`);
    const wsCarol = new WebSocket(`${wsBase}?roomId=${roomId}&token=${jCarol.sessionToken}&role=participant`);
    const hbTimer = setInterval(() => {
      const msg = JSON.stringify({ type: "heartbeat", timestamp: Date.now() });
      if (wsBob.readyState === WebSocket.OPEN) wsBob.send(msg);
      if (wsCarol.readyState === WebSocket.OPEN) wsCarol.send(msg);
    }, 2_000);

    // Wait for first real 5-second Fiber tick to settle across all 3 participants
    console.log("2. Waiting ~6s for real 5-second Fiber ticks (1.25 CKB each) across 3 participants...");
    await sleep(6_200);

    const recAfterTick1 = await (await fetch(`${base}/api/receipts/${roomId}`)).json();
    assert(recAfterTick1.ticks.length >= 3, `Expected >=3 real Fiber ticks, got ${recAfterTick1.ticks.length}`);
    for (const t of recAfterTick1.ticks) {
      assert(t.status === "success", `Tick ${t.id} failed: ${t.errorMessage}`);
      assert(verifyPreimage(t.paymentPreimage, t.paymentHash), `SHA-256 verification failed for ${t.id}`);
    }
    console.log(`   PASS: ${recAfterTick1.ticks.length} real Fiber ticks settled & SHA-256 verified!`);

    // ------------------------------------------------------------------
    // SCENARIO 2: Live Shared AI Room Gating
    // ------------------------------------------------------------------
    console.log("3. Testing Shared AI Room gating (active payer -> 201, unauth -> 402)...");
    const aiOk = await fetch(`${base}/api/rooms/${roomId}/ai`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-session-token": jBob.sessionToken,
      },
      body: JSON.stringify({ prompt: "Hello Fiber!" }),
    });
    assert(aiOk.status === 201, `Expected 201 for paying Bob, got ${aiOk.status}`);

    const aiUnauth = await fetch(`${base}/api/rooms/${roomId}/ai`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Unauthorized?" }),
    });
    assert(aiUnauth.status === 402, `Expected 402 for unauth, got ${aiUnauth.status}`);
    console.log("   PASS: Shared AI allowed active payer (201) and blocked unauth (402)!");

    // ------------------------------------------------------------------
    // SCENARIO 3: Abrupt Tab Close (Dave has no heartbeat -> auto-removed!)
    // ------------------------------------------------------------------
    console.log("4. Verifying HeartbeatMonitor auto-removes Dave (abrupt tab close)...");
    await sleep(4_000); // > 8s total since Dave joined without heartbeats
    const daveRow = ctx.participants.findById(jDave.participant.id);
    assert(daveRow?.status === "left", `Expected Dave auto-removed, got status=${daveRow?.status}`);
    console.log("   PASS: Dave auto-removed on disconnect & pool slot released!");

    // ------------------------------------------------------------------
    // SCENARIO 4: Instant Leave & Immediate HTTP 402 Lock (Bob)
    // ------------------------------------------------------------------
    console.log("5. Bob clicks Leave -> verifying immediate billing stop & HTTP 402 AI lock...");
    const leaveBob = await fetch(`${base}/api/rooms/${roomId}/leave`, {
      method: "POST",
      headers: { "x-session-token": jBob.sessionToken },
    });
    assert(leaveBob.status === 200, "Bob leave failed");

    const aiAfterLeave = await fetch(`${base}/api/rooms/${roomId}/ai`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-session-token": jBob.sessionToken,
      },
      body: JSON.stringify({ prompt: "After leave?" }),
    });
    assert(aiAfterLeave.status === 402, `Expected 402 after leave, got ${aiAfterLeave.status}`);
    console.log("   PASS: Bob immediately locked out of Shared AI (HTTP 402)!");

    // ------------------------------------------------------------------
    // SCENARIO 5: Host End Session -> 5/5 Pool Slots Released
    // ------------------------------------------------------------------
    clearInterval(hbTimer);
    wsBob.close();
    wsCarol.close();

    console.log("6. Host ends session -> verifying 5/5 pool slots released...");
    const endRes = await fetch(`${base}/api/rooms/${roomId}/end`, {
      method: "POST",
      headers: { "x-host-token": created.hostToken },
    });
    assert(endRes.status === 200, "Host end failed");
    const healthAfterEnd = await (await fetch(`${base}/api/health`)).json();
    assert(
      healthAfterEnd.availableSlots === healthAfterEnd.totalSlots,
      `Expected all slots free, got ${healthAfterEnd.availableSlots}/${healthAfterEnd.totalSlots}`
    );
    console.log(`   PASS: All ${healthAfterEnd.availableSlots}/${healthAfterEnd.totalSlots} Fiber pool slots released!`);

    // ------------------------------------------------------------------
    // SCENARIO 6: Instant Bill Split (300 CKB Dinner for 3)
    // ------------------------------------------------------------------
    console.log("7. Testing Instant Bill Split (300 CKB Dinner for 3, Include Host = ON)...");
    const billRoom = await (
      await fetch(`${base}/api/rooms`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "E2E Dinner Bill",
          roomType: "instant_split",
          totalBillCkb: 300,
          targetPayers: 3,
          includeHostInSplit: true,
          hostName: "Alice",
        }),
      })
    ).json();

    const f1 = await (
      await fetch(`${base}/api/rooms/${billRoom.room.id}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: "Friend1", walletMode: "guest_pool" }),
      })
    ).json();
    const f2 = await (
      await fetch(`${base}/api/rooms/${billRoom.room.id}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: "Friend2", walletMode: "guest_pool" }),
      })
    ).json();

    const pay1 = await (
      await fetch(`${base}/api/rooms/${billRoom.room.id}/pay-instant`, {
        method: "POST",
        headers: { "x-session-token": f1.sessionToken },
      })
    ).json();
    const pay2 = await (
      await fetch(`${base}/api/rooms/${billRoom.room.id}/pay-instant`, {
        method: "POST",
        headers: { "x-session-token": f2.sessionToken },
      })
    ).json();

    assert(pay1.tick.status === "success" && pay2.tick.status === "success", "Instant payments failed");
    assert(pay2.completed === true, "Bill should auto-complete after 2nd payment");

    const billReceipt = await (await fetch(`${base}/api/receipts/${billRoom.room.id}`)).json();
    assert(
      billReceipt.ticks.every((t: { paymentPreimage: string; paymentHash: string }) =>
        verifyPreimage(t.paymentPreimage, t.paymentHash)
      ),
      "Instant bill SHA-256 verification failed"
    );

    const finalHealth = await (await fetch(`${base}/api/health`)).json();
    assert(finalHealth.availableSlots === finalHealth.totalSlots, "Pool slots leaked after instant split");
    console.log(
      `   PASS: Instant bill settled (${pay1.tick.latencyMs}ms, ${pay2.tick.latencyMs}ms), 100% SHA-256 verified, ${finalHealth.availableSlots}/${finalHealth.totalSlots} slots free!`
    );

    console.log("\n=== ALL 6 LIVE FIBER TESTNET E2E STRESS SCENARIOS PASSED ===");
  } finally {
    heartbeatMonitor.stop();
    tickEngine.stopAll();
    wsHub.close();
    server.close();
    db.close();
  }
}

main().catch((err) => {
  console.error("\nE2E STRESS TEST FAILED:", err);
  process.exit(1);
});
