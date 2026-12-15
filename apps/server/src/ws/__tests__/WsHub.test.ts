import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import WebSocket from "ws";
import type { WsServerEvent } from "@livesplit/shared";
import { createApp } from "../../app.js";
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
import { WsHub } from "../WsHub.js";

function nextMessage(ws: WebSocket): Promise<WsServerEvent> {
  return new Promise((resolve, reject) => {
    ws.once("message", (data) => {
      try {
        resolve(JSON.parse(data.toString()) as WsServerEvent);
      } catch (err) {
        reject(err);
      }
    });
    ws.once("error", reject);
  });
}

describe("WsHub Real-Time Room State", () => {
  let db: SqliteDb;
  let server: http.Server;
  let wsHub: WsHub;
  let ctx: AppContext;
  let baseUrl: string;
  let wsUrl: string;

  beforeEach(async () => {
    db = createDatabase(":memory:");
    const pool = new NodePoolManager({ poolRpcUrls: [] });
    ctx = {
      db,
      rooms: new RoomRepository(db),
      participants: new ParticipantRepository(db),
      ticks: new PaymentTickRepository(db),
      aiMessages: new AiMessageRepository(db),
      pool,
      ckbUsdRate: 0.01,
      frontendOrigin: "http://localhost:3000",
    };

    const app = createApp(ctx);
    server = http.createServer(app);
    wsHub = new WsHub(server, ctx);
    ctx.broadcastToRoom = (roomId, event) => wsHub.broadcastToRoom(roomId, event);
    ctx.sendToParticipant = (participantId, event) =>
      wsHub.sendToParticipant(participantId, event);

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;
    baseUrl = `http://127.0.0.1:${port}`;
    wsUrl = `ws://127.0.0.1:${port}/ws`;
  });

  afterEach(async () => {
    wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  it("delivers room_snapshot, gates resources by role, updates heartbeats, and broadcasts in <100ms", async () => {
    const room = ctx.rooms.create({
      id: "room-ws-1",
      title: "Live WS Test Room",
      roomType: "universal",
      ratePerMinShannons: 6_000_000_000,
      includeHostInSplit: false,
      maxParticipants: 5,
      passwordHash: null,
      resourceUrl: "https://secret.livesplit.app",
      resourceNotes: "Passcode: 4242",
      hostName: "Alice",
      hostWalletAddress: null,
      hostToken: "host-tok-1",
    });

    const participant = ctx.participants.create({
      id: "part-ws-1",
      roomId: room.id,
      displayName: "Bob",
      walletMode: "guest_pool",
      ckbAddress: null,
      fiberNodeId: "03bob",
      poolSlot: "fnn-pool-1",
      byonRpcUrl: null,
      sessionToken: "sess-tok-1",
      joinedAt: 1_000,
    });

    // Connect Host and Viewer concurrently
    const hostSocket = new WebSocket(`${wsUrl}?roomId=${room.id}&token=${room.hostToken}&role=host`);
    const viewerSocket = new WebSocket(`${wsUrl}?roomId=${room.id}&role=viewer`);
    const partSocket = new WebSocket(`${wsUrl}?roomId=${room.id}&token=${participant.sessionToken}&role=participant`);

    const [hostSnap, viewerSnap, partSnap] = await Promise.all([
      nextMessage(hostSocket),
      nextMessage(viewerSocket),
      nextMessage(partSocket),
    ]);

    expect(hostSnap.type).toBe("room_snapshot");
    if (hostSnap.type === "room_snapshot") {
      expect(hostSnap.gatedResource?.resourceUrl).toBe("https://secret.livesplit.app");
      expect(hostSnap.participants).toHaveLength(1);
    }

    expect(viewerSnap.type).toBe("room_snapshot");
    if (viewerSnap.type === "room_snapshot") {
      expect(viewerSnap.gatedResource).toBeNull();
      expect(viewerSnap.room.resourceUrl).toBeNull();
    }

    expect(partSnap.type).toBe("room_snapshot");
    if (partSnap.type === "room_snapshot") {
      expect(partSnap.gatedResource?.resourceUrl).toBe("https://secret.livesplit.app");
    }

    // Send heartbeat from participant and verify SQLite timestamp advances
    const beforeHb = ctx.participants.findById(participant.id)!.lastHeartbeatAt;
    partSocket.send(JSON.stringify({ type: "heartbeat", timestamp: Date.now() }));
    await new Promise((r) => setTimeout(r, 30));
    const afterHb = ctx.participants.findById(participant.id)!.lastHeartbeatAt;
    expect(afterHb).toBeGreaterThan(beforeHb);

    // Measure live broadcast latency via REST PATCH /settings
    const hostWait = nextMessage(hostSocket);
    const partWait = nextMessage(partSocket);
    const startMs = Date.now();
    const res = await fetch(`${baseUrl}/api/rooms/${room.id}/settings`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-host-token": room.hostToken,
      },
      body: JSON.stringify({ includeHostInSplit: true }),
    });
    expect(res.status).toBe(200);

    const [hostEvt, partEvt] = await Promise.all([hostWait, partWait]);
    const elapsedMs = Date.now() - startMs;

    expect(hostEvt.type).toBe("settings_updated");
    expect(partEvt.type).toBe("settings_updated");
    expect(elapsedMs).toBeLessThan(100);

    hostSocket.close();
    viewerSocket.close();
    partSocket.close();
  });
});
