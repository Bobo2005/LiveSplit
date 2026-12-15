import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// Load local apps/server/.env first (if present), then fall back to monorepo root .env
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

import http from "node:http";
import { DEFAULT_CKB_USD_RATE } from "@livesplit/shared";
import { AiService } from "./ai/AiService.js";
import { createApp } from "./app.js";
import { CkbTreasuryService } from "./ckb/TreasuryService.js";
import type { AppContext } from "./context.js";
import {
  AiMessageRepository,
  BalanceRepository,
  DepositRepository,
  ParticipantRepository,
  PaymentTickRepository,
  PayoutRepository,
  RoomRepository,
  createDatabase,
} from "./db/index.js";
import { HeartbeatMonitor } from "./engine/HeartbeatMonitor.js";
import { TickEngine } from "./engine/TickEngine.js";
import { NodePoolManager } from "./fiber/NodePoolManager.js";
import { WsHub } from "./ws/WsHub.js";

async function bootstrap() {
  const port = Number(process.env.PORT ?? "4000");
  const frontendOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:3000";
  const ckbUsdRate = Number(process.env.CKB_USD_RATE ?? DEFAULT_CKB_USD_RATE);
  const rawFeeBps = Number(process.env.PLATFORM_FEE_BPS ?? "500");
  const platformFeeBps = Number.isInteger(rawFeeBps)
    ? Math.max(0, Math.min(2000, rawFeeBps))
    : 500;

  const db = createDatabase();
  const rooms = new RoomRepository(db);
  const participants = new ParticipantRepository(db);
  const ticks = new PaymentTickRepository(db);
  const aiMessages = new AiMessageRepository(db);
  const balances = new BalanceRepository(db);
  const deposits = new DepositRepository(db);
  const payouts = new PayoutRepository(db);
  const treasury = new CkbTreasuryService();
  const pool = new NodePoolManager({ ckbUsdRate });
  const aiService = new AiService();

  await pool.init(participants);

  const ctx: AppContext = {
    db,
    rooms,
    participants,
    ticks,
    aiMessages,
    balances,
    deposits,
    payouts,
    treasury,
    platformFeeBps,
    pool,
    aiService,
    ckbUsdRate,
    frontendOrigin,
  };

  const app = createApp(ctx);
  const server = http.createServer(app);
  const wsHub = new WsHub(server, ctx);
  const tickEngine = new TickEngine(ctx);
  const heartbeatMonitor = new HeartbeatMonitor(ctx);

  ctx.broadcastToRoom = (roomId, event) => wsHub.broadcastToRoom(roomId, event);
  ctx.sendToParticipant = (participantId, event) =>
    wsHub.sendToParticipant(participantId, event);
  ctx.ensureRoomTicking = (roomId) => tickEngine.ensureRoomTicking(roomId);
  ctx.stopRoomTicking = (roomId) => tickEngine.stopRoomTicking(roomId);

  heartbeatMonitor.start();

  const treasuryAddress = await treasury.getTreasuryAddress();

  server.listen(port, () => {
    console.log(`[LiveSplit Server] Listening on http://localhost:${port}`);
    console.log(`[LiveSplit Server] WebSocket endpoint: ws://localhost:${port}/ws`);
    console.log(`[LiveSplit Server] CORS origin: ${frontendOrigin}`);
    console.log(
      `[LiveSplit Server] Treasury: ${treasuryAddress ? `configured (${treasuryAddress})` : "not configured"}`
    );
  });

  const shutdown = () => {
    console.log("\n[LiveSplit Server] Shutting down gracefully...");
    heartbeatMonitor.stop();
    tickEngine.stopAll();
    wsHub.close();
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((err) => {
  console.error("[LiveSplit Server] Fatal startup error:", err);
  process.exit(1);
});
