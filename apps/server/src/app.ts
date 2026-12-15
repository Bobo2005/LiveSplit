import cors from "cors";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { ZodError } from "zod";
import type { AppContext } from "./context.js";
import { createAiRouter } from "./routes/ai.js";
import { createHealthRouter } from "./routes/health.js";
import { createReceiptsRouter } from "./routes/receipts.js";
import { createRoomsRouter } from "./routes/rooms.js";
import { createWalletRouter } from "./routes/wallet.js";

export function createApp(ctx: AppContext): Express {
  const app = express();

  const allowedOrigins = ctx.frontendOrigin
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`CORS blocked origin: ${origin}`));
        }
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: "1mb" }));

  app.use("/api/health", createHealthRouter(ctx));
  app.use("/api/rooms", createRoomsRouter(ctx));
  app.use("/api/rooms", createAiRouter(ctx));
  app.use("/api/receipts", createReceiptsRouter(ctx));
  app.use("/api/wallet", createWalletRouter(ctx));

  // 404 fallback
  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  // Centralized error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      res.status(400).json({
        error: "Validation error",
        details: err.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      });
      return;
    }

    const message = err instanceof Error ? err.message : "Internal server error";
    console.error("[API Error]", err);
    res.status(500).json({ error: message });
  });

  return app;
}
