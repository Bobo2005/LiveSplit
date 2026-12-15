import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  AiMessageRepository,
  ParticipantRepository,
  PaymentTickRepository,
  RoomRepository,
  createDatabase,
  toPublicRoom,
  type SqliteDb,
} from "../index.js";

describe("SQLite Database & Repositories", () => {
  let db: SqliteDb;
  let rooms: RoomRepository;
  let participants: ParticipantRepository;
  let ticks: PaymentTickRepository;
  let aiMessages: AiMessageRepository;

  beforeEach(() => {
    db = createDatabase(":memory:");
    rooms = new RoomRepository(db);
    participants = new ParticipantRepository(db);
    ticks = new PaymentTickRepository(db);
    aiMessages = new AiMessageRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it("initializes a file-backed SQLite database in WAL mode with foreign_keys ON", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "livesplit-db-"));
    const dbPath = path.join(tmpDir, "test.db");
    const fileDb = createDatabase(dbPath);
    try {
      const jm = fileDb.prepare("PRAGMA journal_mode").get() as { journal_mode: string };
      const fk = fileDb.prepare("PRAGMA foreign_keys").get() as { foreign_keys: number };
      expect(jm.journal_mode.toLowerCase()).toBe("wal");
      expect(fk.foreign_keys).toBe(1);
    } finally {
      fileDb.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("enforces foreign key integrity across tables", () => {
    expect(() =>
      participants.create({
        id: "p-orphan",
        roomId: "non-existent-room",
        displayName: "Ghost",
        walletMode: "guest_pool",
        ckbAddress: null,
        fiberNodeId: "03abc",
        poolSlot: "fnn-pool-1",
        byonRpcUrl: null,
        sessionToken: "tok-1",
      })
    ).toThrow(/FOREIGN KEY/i);
  });

  it("supports full RoomRepository lifecycle and hides gated resources for public view", () => {
    const created = rooms.create({
      id: "room-1",
      title: "Shared AI Compute",
      roomType: "shared_ai",
      ratePerMinShannons: 6_000_000_000,
      includeHostInSplit: false,
      maxParticipants: 5,
      passwordHash: "scrypt:salt:hash",
      resourceUrl: "https://secret.example.com",
      resourceNotes: "Access key: 1234",
      hostName: "Alice",
      hostWalletAddress: "ckt1alice",
      hostToken: "host-secret-token",
    });

    expect(created.status).toBe("active");
    expect(created.hasPassword).toBe(true);
    expect(created.includeHostInSplit).toBe(false);

    const publicHidden = toPublicRoom(created, false);
    expect(publicHidden.resourceUrl).toBeNull();
    expect(publicHidden.resourceNotes).toBeNull();

    const publicGated = toPublicRoom(created, true);
    expect(publicGated.resourceUrl).toBe("https://secret.example.com");

    const updated = rooms.updateSettings("room-1", true);
    expect(updated?.includeHostInSplit).toBe(true);
    expect(rooms.listActiveRooms()).toHaveLength(1);

    const ended = rooms.endRoom("room-1");
    expect(ended?.status).toBe("ended");
    expect(ended?.endedAt).not.toBeNull();
    expect(rooms.listActiveRooms()).toHaveLength(0);
  });

  it("tracks ParticipantRepository heartbeats, failures, grace warnings, leave, and boot cleanup", () => {
    rooms.create({
      id: "room-1",
      title: "Study Room",
      roomType: "universal",
      ratePerMinShannons: 3_000_000_000,
      includeHostInSplit: true,
      maxParticipants: 5,
      passwordHash: null,
      resourceUrl: null,
      resourceNotes: null,
      hostName: "Alice",
      hostWalletAddress: null,
      hostToken: "host-tok",
    });

    const p1 = participants.create({
      id: "p1",
      roomId: "room-1",
      displayName: "Bob",
      walletMode: "ccc_bridge",
      ckbAddress: "ckt1bob",
      fiberNodeId: "03bob",
      poolSlot: "fnn-pool-1",
      byonRpcUrl: null,
      sessionToken: "sess-bob",
      joinedAt: 1_000,
    });

    const p2 = participants.create({
      id: "p2",
      roomId: "room-1",
      displayName: "Carol",
      walletMode: "guest_pool",
      ckbAddress: null,
      fiberNodeId: "03carol",
      poolSlot: "fnn-pool-2",
      byonRpcUrl: null,
      sessionToken: "sess-carol",
      joinedAt: 1_000,
    });

    expect(participants.findActiveByRoom("room-1")).toHaveLength(2);

    // Heartbeat update on p1, p2 goes stale
    participants.updateHeartbeat("p1", 20_000);
    const offline = participants.findOfflineActiveParticipants(15_000);
    expect(offline.map((p) => p.id)).toEqual(["p2"]);

    // Failure & reset
    const failedOnce = participants.recordFailure("p1");
    expect(failedOnce?.status).toBe("grace_warning");
    expect(failedOnce?.consecutiveFailures).toBe(1);

    const recovered = participants.resetFailures("p1");
    expect(recovered?.status).toBe("paying");
    expect(recovered?.consecutiveFailures).toBe(0);

    // Mark p2 left
    participants.markLeft(p2.id, 25_000);
    expect(participants.findActiveByRoom("room-1").map((p) => p.id)).toEqual(["p1"]);

    // Boot cleanup closes remaining stale active participants
    const cleaned = participants.cleanupStaleOnBoot(30_000);
    expect(cleaned).toBe(1);
    expect(participants.findActiveByRoom("room-1")).toHaveLength(0);
    expect(p1.id).toBe("p1");
  });

  it("aggregates PaymentTickRepository totals and persists AiMessageRepository history", () => {
    rooms.create({
      id: "room-ai",
      title: "AI Room",
      roomType: "shared_ai",
      ratePerMinShannons: 6_000_000_000,
      includeHostInSplit: false,
      maxParticipants: 5,
      passwordHash: null,
      resourceUrl: null,
      resourceNotes: null,
      hostName: "Host",
      hostWalletAddress: null,
      hostToken: "htok",
    });

    participants.create({
      id: "p1",
      roomId: "room-ai",
      displayName: "Dev1",
      walletMode: "guest_pool",
      ckbAddress: null,
      fiberNodeId: "03dev1",
      poolSlot: "fnn-pool-1",
      byonRpcUrl: null,
      sessionToken: "stok1",
    });

    expect(ticks.getNextTickNumber("room-ai")).toBe(1);

    ticks.insertTick({
      id: "t1",
      roomId: "room-ai",
      participantId: "p1",
      tickNumber: 1,
      activeDivisor: 1,
      amountShannons: 500_000_000,
      invoiceAddress: "fibt1inv1",
      paymentHash: "0xhash1",
      paymentPreimage: "0xpre1",
      status: "success",
      latencyMs: 180,
      createdAt: 1000,
    });

    ticks.insertTick({
      id: "t2",
      roomId: "room-ai",
      participantId: "p1",
      tickNumber: 2,
      activeDivisor: 1,
      amountShannons: 500_000_000,
      invoiceAddress: "fibt1inv2",
      paymentHash: "0xhash2",
      paymentPreimage: "0xpre2",
      status: "failed",
      errorMessage: "temporary timeout",
      latencyMs: 4000,
      createdAt: 6000,
    });

    ticks.insertTick({
      id: "t3",
      roomId: "room-ai",
      participantId: "p1",
      tickNumber: 3,
      activeDivisor: 1,
      amountShannons: 500_000_000,
      invoiceAddress: "fibt1inv3",
      paymentHash: "0xhash3",
      paymentPreimage: "0xpre3",
      status: "success",
      latencyMs: 210,
      createdAt: 11000,
    });

    expect(ticks.getNextTickNumber("room-ai")).toBe(4);
    expect(ticks.listByRoom("room-ai")).toHaveLength(3);
    expect(ticks.listByParticipant("p1")).toHaveLength(3);

    const roomTotals = ticks.getRoomTotals("room-ai");
    expect(roomTotals).toEqual({
      totalSettledShannons: 1_000_000_000,
      settledTicksCount: 2,
      failedTicksCount: 1,
    });

    const pTotals = ticks.getParticipantTotals("p1");
    expect(pTotals).toEqual({
      participantId: "p1",
      totalPaidShannons: 1_000_000_000,
      settledTicksCount: 2,
      failedTicksCount: 1,
    });

    const lastSettled = ticks.getLastSettledTickForParticipant("p1");
    expect(lastSettled?.id).toBe("t3");
    expect(lastSettled?.participantName).toBe("Dev1");

    // AI messages
    aiMessages.insertMessage({
      id: "m1",
      roomId: "room-ai",
      senderParticipantId: "p1",
      senderName: "Dev1",
      role: "user",
      content: "Explain Fiber channels in 1 sentence.",
      createdAt: 2000,
    });
    aiMessages.insertMessage({
      id: "m2",
      roomId: "room-ai",
      senderParticipantId: null,
      senderName: "LiveSplit AI",
      role: "assistant",
      content: "Fiber channels enable instant off-chain micropayments on Nervos CKB.",
      createdAt: 3000,
    });

    const msgs = aiMessages.listByRoom("room-ai");
    expect(msgs).toHaveLength(2);
    expect(msgs[0].role).toBe("user");
    expect(msgs[1].role).toBe("assistant");
  });
});
