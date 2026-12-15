import { Router } from "express";
import { nanoid } from "nanoid";
import { z } from "zod";
import type { AppContext } from "../context.js";

const promptSchema = z.object({
  prompt: z.string().trim().min(1, "Prompt cannot be empty").max(2000),
});

const RATE_LIMIT_MAX_REQUESTS = 15;
const RATE_LIMIT_WINDOW_MS = 60_000;
const PAYMENT_FRESHNESS_MS = 15_000;
const NEW_JOIN_GRACE_MS = 6_000;

function getHeaderToken(
  value: string | string[] | undefined
): string | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

export function createAiRouter(ctx: AppContext): Router {
  const router = Router();
  const roomRequestTimestamps = new Map<string, number[]>();

  function isRateLimited(roomId: string, now: number): boolean {
    const timestamps = (roomRequestTimestamps.get(roomId) ?? []).filter(
      (ts) => now - ts < RATE_LIMIT_WINDOW_MS
    );
    if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
      roomRequestTimestamps.set(roomId, timestamps);
      return true;
    }
    timestamps.push(now);
    roomRequestTimestamps.set(roomId, timestamps);
    return false;
  }

  // POST /api/rooms/:id/ai — Strictly payment-gated Shared AI Room prompt
  router.post("/:id/ai", async (req, res, next) => {
    try {
      const room = ctx.rooms.findById(req.params.id);
      if (!room) {
        res.status(404).json({ error: "Room not found" });
        return;
      }
      if (room.roomType !== "shared_ai") {
        res
          .status(400)
          .json({ error: "Shared AI prompts are only enabled in shared_ai rooms" });
        return;
      }
      if (room.status !== "active") {
        res.status(409).json({ error: "This session has already ended" });
        return;
      }

      const { prompt } = promptSchema.parse(req.body);
      const now = Date.now();

      // Strict Fiber Payment Gate
      const hostToken = getHeaderToken(req.headers["x-host-token"]);
      const sessionToken = getHeaderToken(req.headers["x-session-token"]);

      let senderParticipantId: string | null = null;
      let senderName: string | null = null;

      if (hostToken && hostToken === room.hostToken) {
        senderName = `${room.hostName} (Host)`;
      } else if (sessionToken) {
        const participant = ctx.participants.findBySessionToken(
          room.id,
          sessionToken
        );
        if (participant && participant.status === "paying") {
          const lastTick = ctx.ticks.getLastSettledTickForParticipant(
            participant.id
          );
          const hasRecentTick = Boolean(
            lastTick && now - lastTick.createdAt <= PAYMENT_FRESHNESS_MS
          );
          const justJoined = now - participant.joinedAt <= NEW_JOIN_GRACE_MS;

          if (hasRecentTick || justJoined) {
            senderParticipantId = participant.id;
            senderName = participant.displayName;
          }
        }
      }

      if (!senderName) {
        res.status(402).json({
          error: "Active Fiber payment stream required to use Shared AI Room",
        });
        return;
      }

      if (isRateLimited(room.id, now)) {
        res.status(429).json({
          error: "Room AI rate limit exceeded (max 15 prompts per minute)",
        });
        return;
      }

      if (!ctx.aiService) {
        res.status(503).json({ error: "AI service is not configured" });
        return;
      }

      // 1. Persist & broadcast user prompt immediately
      const userMessage = ctx.aiMessages.insertMessage({
        id: nanoid(14),
        roomId: room.id,
        senderParticipantId,
        senderName,
        role: "user",
        content: prompt,
      });

      ctx.broadcastToRoom?.(room.id, {
        type: "ai_message",
        message: userMessage,
      });

      // 2. Call Gemini with last 12 room messages as context
      const history = ctx.aiMessages.listRecentByRoom(room.id, 12);
      const replyContent = await ctx.aiService.complete({
        roomTitle: room.title,
        messages: history.map((m) => ({
          role: m.role,
          senderName: m.senderName,
          content: m.content,
        })),
      });

      // 3. Persist & broadcast assistant response
      const assistantMessage = ctx.aiMessages.insertMessage({
        id: nanoid(14),
        roomId: room.id,
        senderParticipantId: null,
        senderName: "Gemini AI",
        role: "assistant",
        content: replyContent,
      });

      ctx.broadcastToRoom?.(room.id, {
        type: "ai_message",
        message: assistantMessage,
      });

      res.status(201).json({
        userMessage,
        assistantMessage,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
