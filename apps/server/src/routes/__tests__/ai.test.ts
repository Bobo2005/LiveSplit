import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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

describe("POST /api/rooms/:id/ai — Strict Fiber Payment Gating", () => {
  let db: SqliteDb;
  let server: http.Server;
  let ctx: AppContext;
  let baseUrl: string;
  let broadcasted: WsServerEvent[];

  beforeEach(async () => {
    db = createDatabase(":memory:");
    broadcasted = [];
    ctx = {
      db,
      rooms: new RoomRepository(db),
      participants: new ParticipantRepository(db),
      ticks: new PaymentTickRepository(db),
      aiMessages: new AiMessageRepository(db),
      pool: new NodePoolManager({ poolRpcUrls: [] }),
      aiService: {
        complete: async ({ messages }) =>
          `Gemini reply to: ${messages[messages.length - 1]?.content}`,
      },
      ckbUsdRate: 0.01,
      frontendOrigin: "http://localhost:3000",
      broadcastToRoom: (_roomId, event) => broadcasted.push(event),
    };

    const app = createApp(ctx);
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  it("allows actively paying participant and immediately returns 402 after Leave", async () => {
    const room = ctx.rooms.create({
      id: "room-ai-gate",
      title: "Gemini Dev Room",
      roomType: "shared_ai",
      ratePerMinShannons: 6_000_000_000,
      includeHostInSplit: false,
      maxParticipants: 5,
      passwordHash: null,
      resourceUrl: null,
      resourceNotes: null,
      hostName: "Alice",
      hostWalletAddress: null,
      hostToken: "host-tok-ai",
    });

    // 1. Unauthenticated caller -> 402 Payment Required
    const unauth = await fetch(`${baseUrl}/api/rooms/${room.id}/ai`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Hello?" }),
    });
    expect(unauth.status).toBe(402);

    // 2. Participant with active paying status + fresh settled Fiber tick -> 201 Created
    const p = ctx.participants.create({
      id: "p-ai-1",
      roomId: room.id,
      displayName: "Bob",
      walletMode: "guest_pool",
      ckbAddress: null,
      fiberNodeId: "03bob",
      poolSlot: "fnn-pool-1",
      byonRpcUrl: null,
      sessionToken: "sess-ai-1",
      joinedAt: Date.now() - 20_000,
    });

    ctx.ticks.insertTick({
      id: "tick-ai-1",
      roomId: room.id,
      participantId: p.id,
      tickNumber: 1,
      activeDivisor: 1,
      amountShannons: 500_000_000,
      invoiceAddress: "fibt1inv",
      paymentHash: "0xhash",
      paymentPreimage: "0xpre",
      status: "success",
      latencyMs: 220,
      createdAt: Date.now() - 2_000,
    });

    const okRes = await fetch(`${baseUrl}/api/rooms/${room.id}/ai`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-session-token": p.sessionToken,
      },
      body: JSON.stringify({ prompt: "Explain Fiber Network" }),
    });
    expect(okRes.status).toBe(201);
    const body = (await okRes.json()) as {
      userMessage: { content: string };
      assistantMessage: { senderName: string; content: string };
    };
    expect(body.userMessage.content).toBe("Explain Fiber Network");
    expect(body.assistantMessage.senderName).toBe("Gemini AI");
    expect(body.assistantMessage.content).toContain("Explain Fiber Network");
    expect(broadcasted.filter((e) => e.type === "ai_message")).toHaveLength(2);

    // 3. Participant leaves -> immediately returns 402 Payment Required!
    const leaveRes = await fetch(`${baseUrl}/api/rooms/${room.id}/leave`, {
      method: "POST",
      headers: { "x-session-token": p.sessionToken },
    });
    expect(leaveRes.status).toBe(200);

    const lockedRes = await fetch(`${baseUrl}/api/rooms/${room.id}/ai`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-session-token": p.sessionToken,
      },
      body: JSON.stringify({ prompt: "Can I still ask?" }),
    });
    expect(lockedRes.status).toBe(402);
  });

  it("rejects prompts on non-shared_ai rooms with 400", async () => {
    const room = ctx.rooms.create({
      id: "room-bill-ai",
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

    const res = await fetch(`${baseUrl}/api/rooms/${room.id}/ai`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-host-token": "htok",
      },
      body: JSON.stringify({ prompt: "Hi" }),
    });
    expect(res.status).toBe(400);
  });
});
