import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { WsServerEvent } from "@livesplit/shared";
import type { AppContext } from "../../context.js";
import {
  AiMessageRepository,
  ParticipantRepository,
  PaymentTickRepository,
  RoomRepository,
  createDatabase,
  type SqliteDb,
} from "../../db/index.js";
import { NodePoolManager } from "../../fiber/NodePoolManager.js";
import { HeartbeatMonitor } from "../HeartbeatMonitor.js";

describe("HeartbeatMonitor", () => {
  let db: SqliteDb;
  let ctx: AppContext;
  let broadcasted: Array<{ roomId: string; event: WsServerEvent }>;

  beforeEach(() => {
    db = createDatabase(":memory:");
    broadcasted = [];
    ctx = {
      db,
      rooms: new RoomRepository(db),
      participants: new ParticipantRepository(db),
      ticks: new PaymentTickRepository(db),
      aiMessages: new AiMessageRepository(db),
      pool: new NodePoolManager({ poolRpcUrls: [] }),
      ckbUsdRate: 0.01,
      frontendOrigin: "http://localhost:3000",
      broadcastToRoom: (roomId, event) => broadcasted.push({ roomId, event }),
    };
  });

  afterEach(() => {
    db.close();
  });

  it("auto-removes offline participants (>10s) in streaming rooms and rebalances remaining split", () => {
    ctx.rooms.create({
      id: "room-hb-1",
      title: "AI Room",
      roomType: "shared_ai",
      ratePerMinShannons: 6_000_000_000, // 60 CKB/min
      includeHostInSplit: false,
      maxParticipants: 5,
      passwordHash: null,
      resourceUrl: null,
      resourceNotes: null,
      hostName: "Alice",
      hostWalletAddress: null,
      hostToken: "htok",
    });

    ctx.participants.create({
      id: "p-stale",
      roomId: "room-hb-1",
      displayName: "StaleBob",
      walletMode: "guest_pool",
      ckbAddress: null,
      fiberNodeId: "03bob",
      poolSlot: "fnn-pool-1",
      byonRpcUrl: null,
      sessionToken: "tok-bob",
      joinedAt: 1_000,
    });

    ctx.participants.create({
      id: "p-fresh",
      roomId: "room-hb-1",
      displayName: "FreshCarol",
      walletMode: "guest_pool",
      ckbAddress: null,
      fiberNodeId: "03carol",
      poolSlot: "fnn-pool-2",
      byonRpcUrl: null,
      sessionToken: "tok-carol",
      joinedAt: 1_000,
    });

    ctx.participants.updateHeartbeat("p-fresh", 20_000);

    const monitor = new HeartbeatMonitor(ctx, 2_000, 10_000);
    const removed = monitor.sweep(25_000);

    expect(removed).toEqual(["p-stale"]);
    expect(ctx.participants.findById("p-stale")?.status).toBe("left");
    expect(ctx.participants.findById("p-fresh")?.status).toBe("paying");

    expect(broadcasted).toHaveLength(1);
    const evt = broadcasted[0].event;
    expect(evt.type).toBe("participant_left");
    if (evt.type === "participant_left") {
      expect(evt.participantId).toBe("p-stale");
      expect(evt.reason).toBe("disconnected");
      // Remaining 1 participant now takes 100% of 60 CKB/min (5 CKB per 5s tick)
      expect(evt.liveSplit.activeParticipants).toBe(1);
      expect(evt.liveSplit.perMinShannons).toBe(6_000_000_000);
    }
  });

  it("does NOT auto-remove participants in instant_split rooms", () => {
    ctx.rooms.create({
      id: "room-bill-1",
      title: "Dinner",
      roomType: "instant_split",
      ratePerMinShannons: 0,
      totalBillShannons: 30_000_000_000,
      targetPayers: 3,
      includeHostInSplit: true,
      maxParticipants: 5,
      passwordHash: null,
      resourceUrl: null,
      resourceNotes: null,
      hostName: "Alice",
      hostWalletAddress: null,
      hostToken: "htok",
    });

    ctx.participants.create({
      id: "p-dinner",
      roomId: "room-bill-1",
      displayName: "Friend",
      walletMode: "guest_pool",
      ckbAddress: null,
      fiberNodeId: "03f",
      poolSlot: "fnn-pool-1",
      byonRpcUrl: null,
      sessionToken: "tok-f",
      joinedAt: 1_000,
    });

    const monitor = new HeartbeatMonitor(ctx, 2_000, 10_000);
    const removed = monitor.sweep(50_000);
    expect(removed).toEqual([]);
    expect(ctx.participants.findById("p-dinner")?.status).toBe("paying");
  });
});
