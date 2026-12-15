import { Router } from "express";
import type { AppContext } from "../context.js";
import { toPublicParticipant, toPublicRoom } from "../db/index.js";
import { buildRoomPayoutSummary } from "./rooms.js";

function readHeader(value: string | string[] | undefined): string | null {
  if (!value) return null;
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : null;
}

function normalizeAddress(address: string | null | undefined): string | null {
  if (!address) return null;
  const trimmed = address.trim().toLowerCase();
  return trimmed || null;
}

export function createReceiptsRouter(ctx: AppContext): Router {
  const router = Router();

  // GET /api/receipts — Recent verified payment proofs scoped strictly to the caller's wallet
  router.get("/", (req, res, next) => {
    try {
      const walletAddr = normalizeAddress(readHeader(req.headers["x-wallet-address"]));
      if (!walletAddr) {
        res.json({ proofs: [] });
        return;
      }

      const recent = ctx.ticks.listRecentSettled(100);
      const roomCache = new Map<string, ReturnType<typeof ctx.rooms.findById>>();
      const participantCache = new Map<
        string,
        ReturnType<typeof ctx.participants.findById>
      >();

      const ownProofs = recent
        .filter((tick) => {
          let room = roomCache.get(tick.roomId);
          if (room === undefined) {
            room = ctx.rooms.findById(tick.roomId);
            roomCache.set(tick.roomId, room);
          }
          if (room && normalizeAddress(room.hostWalletAddress) === walletAddr) {
            return true;
          }

          let participant = participantCache.get(tick.participantId);
          if (participant === undefined) {
            participant = ctx.participants.findById(tick.participantId);
            participantCache.set(tick.participantId, participant);
          }
          return Boolean(
            participant && normalizeAddress(participant.ckbAddress) === walletAddr
          );
        })
        .slice(0, 30);

      res.json({ proofs: ownProofs });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/receipts/:roomId — Wallet-authorized session receipt
  // Only the room host (full receipt) or a participant wallet in that room (their own ticks) may access it.
  router.get("/:roomId", (req, res, next) => {
    try {
      const room = ctx.rooms.findById(req.params.roomId);
      if (!room) {
        res.status(404).json({ error: "Session receipt not found" });
        return;
      }

      const walletAddr = normalizeAddress(readHeader(req.headers["x-wallet-address"]));
      const hostToken = readHeader(req.headers["x-host-token"]);
      const sessionToken = readHeader(req.headers["x-session-token"]);

      if (!walletAddr && !hostToken && !sessionToken) {
        res.status(401).json({
          error: "Connect your wallet to view this receipt.",
        });
        return;
      }

      const allParticipants = ctx.participants.findAllByRoom(room.id);

      const isHost =
        Boolean(
          walletAddr &&
            room.hostWalletAddress &&
            normalizeAddress(room.hostWalletAddress) === walletAddr
        ) || Boolean(hostToken && hostToken === room.hostToken);

      const matchingParticipants = allParticipants.filter(
        (p) =>
          Boolean(walletAddr && normalizeAddress(p.ckbAddress) === walletAddr) ||
          Boolean(sessionToken && p.sessionToken === sessionToken)
      );

      if (!isHost && matchingParticipants.length === 0) {
        res.status(403).json({
          error:
            "Access denied. This receipt belongs to another wallet.",
        });
        return;
      }

      const visibleParticipants = isHost ? allParticipants : matchingParticipants;
      const visibleParticipantIds = new Set(visibleParticipants.map((p) => p.id));

      const allTicks = ctx.ticks.listByRoom(room.id);
      const visibleTicks = isHost
        ? allTicks
        : allTicks.filter((t) => visibleParticipantIds.has(t.participantId));

      const roomTotals = isHost
        ? ctx.ticks.getRoomTotals(room.id)
        : visibleTicks.reduce(
            (acc, t) => {
              if (t.status === "success") {
                acc.totalSettledShannons += t.amountShannons;
                acc.settledTicksCount += 1;
              } else {
                acc.failedTicksCount += 1;
              }
              return acc;
            },
            { totalSettledShannons: 0, settledTicksCount: 0, failedTicksCount: 0 }
          );

      const now = Date.now();
      const sessionEnd = room.endedAt ?? now;

      const participantSummaries = visibleParticipants.map((p) => {
        const totals = ctx.ticks.getParticipantTotals(p.id);
        const endTs = p.leftAt ?? sessionEnd;
        const durationMs = Math.max(0, endTs - p.joinedAt);
        const durationMin = durationMs / 60_000;
        const avgRatePerMinShannons =
          durationMin > 0.05
            ? Math.round(totals.totalPaidShannons / durationMin)
            : totals.totalPaidShannons;

        return {
          ...toPublicParticipant(p),
          durationMs,
          totalPaidShannons: totals.totalPaidShannons,
          settledTicksCount: totals.settledTicksCount,
          failedTicksCount: totals.failedTicksCount,
          avgRatePerMinShannons,
        };
      });

      res.json({
        room: toPublicRoom(room, false),
        ckbUsdRate: ctx.ckbUsdRate,
        durationMs: Math.max(0, sessionEnd - room.createdAt),
        totals: roomTotals,
        participants: participantSummaries,
        ticks: visibleTicks,
        ...(isHost ? { payoutSummary: buildRoomPayoutSummary(ctx, room) } : {}),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
