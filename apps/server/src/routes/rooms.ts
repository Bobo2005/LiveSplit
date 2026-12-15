import { Router } from "express";
import { nanoid } from "nanoid";
import { z } from "zod";
import {
  calculateInstantSplit,
  calculateLiveSplit,
  calculateRevenueSplit,
  ckbToShannons,
  toLiveSplitSnapshot,
  type RoomPayoutSummary,
} from "@livesplit/shared";
import {
  MIN_CKB_L1_PAYOUT_SHANNONS,
  TreasuryConfigError,
} from "../ckb/TreasuryService.js";
import type { AppContext } from "../context.js";
import {
  RoomAlreadyWithdrawnError,
  toPublicParticipant,
  toPublicRoom,
  type RoomRecord,
} from "../db/index.js";
import { FiberRpcClient } from "../fiber/FiberRpcClient.js";
import {
  ByonValidationError,
  PoolExhaustedError,
} from "../fiber/NodePoolManager.js";
import {
  generateSecureToken,
  hashPassword,
  verifyPassword,
} from "../utils/security.js";

const createRoomSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    roomType: z.enum(["shared_ai", "universal", "instant_split"]),
    ratePerMinCkb: z.number().min(1).max(100_000).optional(),
    totalBillCkb: z.number().min(1).max(1_000_000).optional(),
    targetPayers: z.number().int().min(2).max(20).optional(),
    includeHostInSplit: z.boolean().default(false),
    maxParticipants: z.number().int().min(1).max(5).default(5),
    password: z.string().trim().min(1).max(100).optional(),
    resourceUrl: z.string().trim().url().max(500).optional().or(z.literal("")),
    resourceNotes: z.string().trim().max(1000).optional().or(z.literal("")),
    hostName: z.string().trim().min(1).max(60).default("Host"),
    hostWalletAddress: z
      .string({ required_error: "Please connect your wallet before creating a room." })
      .trim()
      .min(1, "Please connect your wallet before creating a room.")
      .max(150),
  })
  .superRefine((data, ctx) => {
    if (data.roomType === "instant_split") {
      if (data.totalBillCkb === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["totalBillCkb"],
          message: "totalBillCkb (>= 1) is required for instant_split rooms",
        });
      }
      if (data.targetPayers === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetPayers"],
          message: "targetPayers (2..20) is required for instant_split rooms",
        });
      }
    } else if (data.ratePerMinCkb === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ratePerMinCkb"],
        message: "ratePerMinCkb (>= 1) is required for live streaming rooms",
      });
    }
  });

const joinRoomSchema = z
  .object({
    displayName: z.string().trim().min(1).max(60),
    walletMode: z.enum(["ccc_bridge", "guest_pool", "byon_rpc"]),
    ckbAddress: z.string().trim().max(150).optional().nullable(),
    byonRpcUrl: z.string().trim().url().max(300).optional().nullable(),
    password: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.walletMode === "byon_rpc" && !data.byonRpcUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["byonRpcUrl"],
        message: "byonRpcUrl is required when walletMode is byon_rpc",
      });
    }
  });

const updateSettingsSchema = z.object({
  includeHostInSplit: z.boolean(),
});

const kickSchema = z.object({
  participantId: z.string().min(1),
});

const roomWithdrawSchema = z.object({
  merchantAddress: z.string().trim().min(10).max(150).optional(),
  merchantLabel: z.string().trim().min(1).max(80).optional(),
});

export function buildRoomPayoutSummary(
  ctx: AppContext,
  room: RoomRecord
): RoomPayoutSummary {
  const totals = ctx.ticks.getRoomTotals(room.id);
  const feeBps = ctx.platformFeeBps ?? 500;
  const split = calculateRevenueSplit(totals.totalSettledShannons, feeBps);
  const payout = ctx.payouts ? ctx.payouts.findActiveOrSentByRoom(room.id) : null;
  const alreadyWithdrawn = Boolean(payout && payout.status === "sent");
  const pendingPayout = Boolean(payout && payout.status === "pending");
  const net = Number(split.hostPayoutShannons);

  return {
    roomId: room.id,
    grossCollectedShannons: Number(split.grossShannons),
    platformFeeShannons: Number(split.platformFeeShannons),
    hostNetPayoutShannons: net,
    feeBps: split.feeBps,
    feePercent: split.feePercent,
    hostWalletAddress: room.hostWalletAddress,
    alreadyWithdrawn,
    canWithdraw:
      !alreadyWithdrawn && !pendingPayout && net >= MIN_CKB_L1_PAYOUT_SHANNONS,
    minWithdrawShannons: MIN_CKB_L1_PAYOUT_SHANNONS,
    payout,
  };
}

function getHeaderToken(
  value: string | string[] | undefined
): string | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

export function createRoomsRouter(ctx: AppContext): Router {
  const router = Router();
  const instantPayInFlight = new Set<string>();

  // GET /api/rooms — List recent sessions for the History page (privacy-scoped per wallet)
  router.get("/", (req, res, next) => {
    try {
      const walletAddr = getHeaderToken(req.headers["x-wallet-address"])
        ?.trim()
        .toLowerCase();
      const recent = ctx.rooms.listRecentRooms(50);
      const items = recent.map((room) => {
        const allParticipants = ctx.participants.findAllByRoom(room.id);
        const activeParticipantsCount = allParticipants.filter(
          (p) => p.status !== "left"
        ).length;

        const isHost = Boolean(
          walletAddr &&
            room.hostWalletAddress &&
            room.hostWalletAddress.trim().toLowerCase() === walletAddr
        );
        const isParticipant = Boolean(
          walletAddr &&
            allParticipants.some(
              (p) => p.ckbAddress && p.ckbAddress.trim().toLowerCase() === walletAddr
            )
        );
        const canViewReceipt = isHost || isParticipant;

        const totals = canViewReceipt
          ? ctx.ticks.getRoomTotals(room.id)
          : { totalSettledShannons: 0, settledTicksCount: 0, failedTicksCount: 0 };

        return {
          room: toPublicRoom(room, false),
          totals,
          participantsCount: allParticipants.length,
          activeParticipantsCount,
          canViewReceipt,
          ...(isHost ? { payoutSummary: buildRoomPayoutSummary(ctx, room) } : {}),
        };
      });
      res.json({ rooms: items });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/rooms — Create a new room (all 3 modes)
  router.post("/", (req, res, next) => {
    try {
      const parsed = createRoomSchema.parse(req.body);
      let roomId = nanoid(10);
      while (ctx.rooms.findById(roomId)) {
        roomId = nanoid(10);
      }
      const hostToken = generateSecureToken(24);

      const ratePerMinShannons =
        parsed.roomType === "instant_split"
          ? 0
          : Number(ckbToShannons(parsed.ratePerMinCkb!));

      const totalBillShannons =
        parsed.roomType === "instant_split"
          ? Number(ckbToShannons(parsed.totalBillCkb!))
          : null;

      const targetPayers =
        parsed.roomType === "instant_split" ? parsed.targetPayers! : null;

      const record = ctx.rooms.create({
        id: roomId,
        title: parsed.title,
        roomType: parsed.roomType,
        ratePerMinShannons,
        totalBillShannons,
        targetPayers,
        includeHostInSplit: parsed.includeHostInSplit,
        maxParticipants: parsed.maxParticipants,
        passwordHash: parsed.password ? hashPassword(parsed.password) : null,
        resourceUrl: parsed.resourceUrl ? parsed.resourceUrl : null,
        resourceNotes: parsed.resourceNotes ? parsed.resourceNotes : null,
        hostName: parsed.hostName,
        hostWalletAddress: parsed.hostWalletAddress ?? null,
        hostToken,
      });

      const joinUrl = `${ctx.frontendOrigin.replace(/\/$/, "")}/room/${roomId}`;

      res.status(201).json({
        room: toPublicRoom(record, true),
        hostToken,
        joinUrl,
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/rooms/:id — Public room metadata + projected share
  router.get("/:id", (req, res, next) => {
    try {
      const record = ctx.rooms.findById(req.params.id);
      if (!record) {
        res.status(404).json({ error: "Room not found" });
        return;
      }

      const hostToken = getHeaderToken(req.headers["x-host-token"]);
      const sessionToken = getHeaderToken(req.headers["x-session-token"]);

      const isHost = Boolean(hostToken && hostToken === record.hostToken);
      const authParticipant = sessionToken
        ? ctx.participants.findBySessionToken(record.id, sessionToken)
        : null;
      const isPayingParticipant = Boolean(
        authParticipant &&
          (authParticipant.status === "paying" ||
            authParticipant.status === "grace_warning")
      );

      const includeGated = isHost || isPayingParticipant;
      const activeParticipants = ctx.participants.findActiveByRoom(record.id);
      const totals = ctx.ticks.getRoomTotals(record.id);

      let liveSplit = null;
      let projectedJoinSplit = null;
      let instantSplit = null;

      if (record.roomType === "instant_split" && record.totalBillShannons && record.targetPayers) {
        const calc = calculateInstantSplit({
          totalBillShannons: record.totalBillShannons,
          targetPayers: record.targetPayers,
          includeHostInSplit: record.includeHostInSplit,
        });
        instantSplit = {
          totalBillShannons: Number(calc.totalBillShannons),
          targetPayers: calc.targetPayers,
          expectedParticipantPayers: calc.expectedParticipantPayers,
          perPersonShareShannons: Number(calc.perPersonShareShannons),
          perPersonShareHex: calc.perPersonShareHex,
          paidCount: totals.settledTicksCount,
        };
      } else {
        liveSplit = toLiveSplitSnapshot(
          calculateLiveSplit({
            ratePerMinShannons: record.ratePerMinShannons,
            activeParticipants: activeParticipants.length,
            includeHostInSplit: record.includeHostInSplit,
          })
        );
        projectedJoinSplit = toLiveSplitSnapshot(
          calculateLiveSplit({
            ratePerMinShannons: record.ratePerMinShannons,
            activeParticipants: activeParticipants.length + 1,
            includeHostInSplit: record.includeHostInSplit,
          })
        );
      }

      res.json({
        room: toPublicRoom(record, includeGated),
        activeParticipantsCount: activeParticipants.length,
        liveSplit,
        projectedJoinSplit,
        instantSplit,
        totals,
        availablePoolSlots: ctx.pool.getClusterStatus().availableSlots,
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/rooms/:id/join — Join room & allocate Fiber slot or BYON RPC
  router.post("/:id/join", async (req, res, next) => {
    try {
      const record = ctx.rooms.findById(req.params.id);
      if (!record) {
        res.status(404).json({ error: "Room not found" });
        return;
      }
      if (record.status !== "active") {
        res.status(409).json({ error: "This session has already ended" });
        return;
      }

      const parsed = joinRoomSchema.parse(req.body);

      if (record.passwordHash) {
        if (!parsed.password || !verifyPassword(parsed.password, record.passwordHash)) {
          res.status(403).json({ error: "Invalid room password" });
          return;
        }
      }

      const activeParticipants = ctx.participants.findActiveByRoom(record.id);
      if (
        record.roomType !== "instant_split" &&
        activeParticipants.length >= record.maxParticipants
      ) {
        res.status(409).json({ error: "Room has reached maximum capacity" });
        return;
      }

      // Check sufficient LiveSplit balance for connected-wallet (ccc_bridge) joiners
      if (parsed.walletMode === "ccc_bridge" && parsed.ckbAddress && ctx.balances) {
        const bal = ctx.balances.getBalance(parsed.ckbAddress);
        let requiredShannons = 0;
        if (
          record.roomType === "instant_split" &&
          record.totalBillShannons &&
          record.targetPayers
        ) {
          requiredShannons = Number(
            calculateInstantSplit({
              totalBillShannons: record.totalBillShannons,
              targetPayers: record.targetPayers,
              includeHostInSplit: record.includeHostInSplit,
            }).perPersonShareShannons
          );
        } else {
          requiredShannons = Number(
            calculateLiveSplit({
              ratePerMinShannons: record.ratePerMinShannons,
              activeParticipants: activeParticipants.length + 1,
              includeHostInSplit: record.includeHostInSplit,
            }).tickShannons
          );
        }

        if (bal.availableShannons < requiredShannons) {
          res.status(402).json({
            error:
              "Insufficient LiveSplit balance. Please top up your balance using the Top Up button in the top bar (or join with a 1-Click Guest Wallet).",
          });
          return;
        }
      }

      const participantId = nanoid(12);
      const sessionToken = generateSecureToken(24);
      let fiberNodeId: string;
      let poolSlot: string | null = null;
      let byonRpcUrl: string | null = null;

      if (parsed.walletMode === "byon_rpc") {
        const validated = await ctx.pool.validateByonRpc(parsed.byonRpcUrl!);
        fiberNodeId = validated.nodeId;
        byonRpcUrl = parsed.byonRpcUrl!;
      } else {
        const allocated = ctx.pool.allocateSlot(participantId);
        fiberNodeId = allocated.nodeId;
        poolSlot = allocated.slotId;
      }

      let participantRecord;
      try {
        participantRecord = ctx.participants.create({
          id: participantId,
          roomId: record.id,
          displayName: parsed.displayName,
          walletMode: parsed.walletMode,
          ckbAddress: parsed.ckbAddress ?? null,
          fiberNodeId,
          poolSlot,
          byonRpcUrl,
          sessionToken,
        });
      } catch (dbErr) {
        ctx.pool.releaseSlot(poolSlot);
        throw dbErr;
      }

      const updatedActive = ctx.participants.findActiveByRoom(record.id);
      const liveSplit = toLiveSplitSnapshot(
        calculateLiveSplit({
          ratePerMinShannons: record.ratePerMinShannons,
          activeParticipants: updatedActive.length,
          includeHostInSplit: record.includeHostInSplit,
        })
      );

      ctx.broadcastToRoom?.(record.id, {
        type: "participant_joined",
        participant: toPublicParticipant(participantRecord),
        liveSplit,
      });

      if (record.roomType !== "instant_split") {
        ctx.ensureRoomTicking?.(record.id);
      }

      res.status(201).json({
        participant: toPublicParticipant(participantRecord),
        sessionToken,
        liveSplit,
      });
    } catch (err) {
      if (err instanceof PoolExhaustedError) {
        res.status(503).json({ error: err.message });
        return;
      }
      if (err instanceof ByonValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  });

  // POST /api/rooms/:id/leave — Participant leaves immediately
  router.post("/:id/leave", (req, res, next) => {
    try {
      const record = ctx.rooms.findById(req.params.id);
      if (!record) {
        res.status(404).json({ error: "Room not found" });
        return;
      }

      const sessionToken = getHeaderToken(req.headers["x-session-token"]);
      if (!sessionToken) {
        res.status(401).json({ error: "Missing x-session-token header" });
        return;
      }

      const participant = ctx.participants.findBySessionToken(
        record.id,
        sessionToken
      );
      if (!participant) {
        res.status(403).json({ error: "Invalid session token" });
        return;
      }

      ctx.participants.markLeft(participant.id);
      ctx.pool.releaseSlot(participant.poolSlot);

      const remainingActive = ctx.participants.findActiveByRoom(record.id);
      if (remainingActive.length === 0) {
        ctx.stopRoomTicking?.(record.id);
      }

      const liveSplit = toLiveSplitSnapshot(
        calculateLiveSplit({
          ratePerMinShannons: record.ratePerMinShannons,
          activeParticipants: remainingActive.length,
          includeHostInSplit: record.includeHostInSplit,
        })
      );

      ctx.broadcastToRoom?.(record.id, {
        type: "participant_left",
        participantId: participant.id,
        reason: "left",
        liveSplit,
      });

      res.json({
        ok: true,
        participantId: participant.id,
        receiptUrl: `/receipt/${record.id}?participant=${participant.id}`,
        liveSplit,
      });
    } catch (err) {
      next(err);
    }
  });

  // PATCH /api/rooms/:id/settings — Host toggles includeHostInSplit
  router.patch("/:id/settings", (req, res, next) => {
    try {
      const record = ctx.rooms.findById(req.params.id);
      if (!record) {
        res.status(404).json({ error: "Room not found" });
        return;
      }

      const hostToken = getHeaderToken(req.headers["x-host-token"]);
      if (!hostToken || hostToken !== record.hostToken) {
        res.status(403).json({ error: "Host authorization required" });
        return;
      }

      const parsed = updateSettingsSchema.parse(req.body);
      const updated = ctx.rooms.updateSettings(record.id, parsed.includeHostInSplit)!;
      const active = ctx.participants.findActiveByRoom(record.id);

      const liveSplit = toLiveSplitSnapshot(
        calculateLiveSplit({
          ratePerMinShannons: updated.ratePerMinShannons,
          activeParticipants: active.length,
          includeHostInSplit: updated.includeHostInSplit,
        })
      );

      ctx.broadcastToRoom?.(record.id, {
        type: "settings_updated",
        includeHostInSplit: updated.includeHostInSplit,
        liveSplit,
      });

      res.json({
        room: toPublicRoom(updated, true),
        liveSplit,
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/rooms/:id/kick — Host kicks a participant
  router.post("/:id/kick", (req, res, next) => {
    try {
      const record = ctx.rooms.findById(req.params.id);
      if (!record) {
        res.status(404).json({ error: "Room not found" });
        return;
      }

      const hostToken = getHeaderToken(req.headers["x-host-token"]);
      if (!hostToken || hostToken !== record.hostToken) {
        res.status(403).json({ error: "Host authorization required" });
        return;
      }

      const { participantId } = kickSchema.parse(req.body);
      const target = ctx.participants.findById(participantId);
      if (!target || target.roomId !== record.id) {
        res.status(404).json({ error: "Participant not found in this room" });
        return;
      }

      ctx.participants.markLeft(target.id);
      ctx.pool.releaseSlot(target.poolSlot);

      const remaining = ctx.participants.findActiveByRoom(record.id);
      if (remaining.length === 0) {
        ctx.stopRoomTicking?.(record.id);
      }

      const liveSplit = toLiveSplitSnapshot(
        calculateLiveSplit({
          ratePerMinShannons: record.ratePerMinShannons,
          activeParticipants: remaining.length,
          includeHostInSplit: record.includeHostInSplit,
        })
      );

      ctx.broadcastToRoom?.(record.id, {
        type: "participant_left",
        participantId: target.id,
        reason: "kicked",
        liveSplit,
      });

      res.json({ ok: true, participantId: target.id, liveSplit });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/rooms/:id/end — Host ends the session & releases all slots
  router.post("/:id/end", (req, res, next) => {
    try {
      const record = ctx.rooms.findById(req.params.id);
      if (!record) {
        res.status(404).json({ error: "Room not found" });
        return;
      }

      const hostToken = getHeaderToken(req.headers["x-host-token"]);
      if (!hostToken || hostToken !== record.hostToken) {
        res.status(403).json({ error: "Host authorization required" });
        return;
      }

      ctx.stopRoomTicking?.(record.id);
      const activeBeforeEnd = ctx.participants.markAllLeftByRoom(record.id);
      for (const p of activeBeforeEnd) {
        ctx.pool.releaseSlot(p.poolSlot);
      }

      const ended = ctx.rooms.endRoom(record.id)!;
      const totals = ctx.ticks.getRoomTotals(record.id);
      const receiptUrl = `/receipt/${record.id}`;

      ctx.broadcastToRoom?.(record.id, {
        type: "room_ended",
        receiptUrl,
        totals,
      });

      res.json({
        room: toPublicRoom(ended, true),
        receiptUrl,
        totals,
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/rooms/:id/pay-instant — One-time ~230ms real Fiber settlement for Instant Bill Split
  router.post("/:id/pay-instant", async (req, res, next) => {
    let lockedParticipantId: string | null = null;
    try {
      const record = ctx.rooms.findById(req.params.id);
      if (!record) {
        res.status(404).json({ error: "Room not found" });
        return;
      }
      if (record.roomType !== "instant_split") {
        res
          .status(400)
          .json({ error: "pay-instant is only valid for instant_split rooms" });
        return;
      }
      if (record.status !== "active") {
        res.status(409).json({ error: "This bill split is already completed" });
        return;
      }
      if (!record.totalBillShannons || !record.targetPayers) {
        res.status(500).json({ error: "Room is missing bill split configuration" });
        return;
      }

      const sessionToken = getHeaderToken(req.headers["x-session-token"]);
      if (!sessionToken) {
        res.status(401).json({ error: "Missing x-session-token header" });
        return;
      }

      const participant = ctx.participants.findBySessionToken(
        record.id,
        sessionToken
      );
      if (!participant) {
        res.status(403).json({ error: "Invalid session token" });
        return;
      }

      if (instantPayInFlight.has(participant.id)) {
        res.status(409).json({ error: "Payment is already in progress" });
        return;
      }

      const existingSettled = ctx.ticks.getLastSettledTickForParticipant(
        participant.id
      );
      if (existingSettled) {
        res.status(409).json({ error: "You have already paid your share" });
        return;
      }

      instantPayInFlight.add(participant.id);
      lockedParticipantId = participant.id;

      const calc = calculateInstantSplit({
        totalBillShannons: record.totalBillShannons,
        targetPayers: record.targetPayers,
        includeHostInSplit: record.includeHostInSplit,
      });

      // Deduct from connected-wallet LiveSplit balance before settling instant split
      let deductedFromBalance = false;
      if (
        participant.walletMode === "ccc_bridge" &&
        participant.ckbAddress &&
        ctx.balances
      ) {
        const deduction = ctx.balances.deductIfSufficient(
          participant.ckbAddress,
          Number(calc.perPersonShareShannons)
        );
        if (!deduction.ok) {
          res.status(402).json({
            error:
              "Insufficient LiveSplit balance to pay your share. Please top up your balance first.",
          });
          return;
        }
        deductedFromBalance = true;
      }

      const payerClient =
        participant.walletMode === "byon_rpc" && participant.byonRpcUrl
          ? new FiberRpcClient(participant.byonRpcUrl, 5_000)
          : participant.poolSlot
            ? ctx.pool.getRpcClientForSlot(participant.poolSlot)
            : null;

      if (!payerClient) {
        if (deductedFromBalance && participant.ckbAddress && ctx.balances) {
          ctx.balances.credit(
            participant.ckbAddress,
            Number(calc.perPersonShareShannons)
          );
        }
        res
          .status(503)
          .json({ error: "No Fiber RPC client available for this participant" });
        return;
      }

      const hostClient = ctx.pool.getHostClient();
      const invoice = await hostClient.newInvoice({
        amountShannons: calc.perPersonShareShannons,
        description: `LiveSplit bill:${record.id} payer:${participant.displayName}`,
        expirySeconds: 120,
      });

      const settlement = await payerClient.sendPaymentAndConfirm(
        invoice.invoiceAddress,
        5_000
      );

      if (settlement.status !== "Success") {
        if (deductedFromBalance && participant.ckbAddress && ctx.balances) {
          ctx.balances.credit(
            participant.ckbAddress,
            Number(calc.perPersonShareShannons)
          );
        }
        ctx.ticks.insertTick({
          id: nanoid(14),
          roomId: record.id,
          participantId: participant.id,
          tickNumber: 1,
          activeDivisor: calc.targetPayers,
          amountShannons: Number(calc.perPersonShareShannons),
          invoiceAddress: invoice.invoiceAddress,
          paymentHash: invoice.paymentHash,
          paymentPreimage: invoice.paymentPreimage,
          status: "failed",
          errorMessage: settlement.error ?? "Fiber instant payment failed",
          latencyMs: settlement.latencyMs,
        });

        res.status(502).json({
          error: settlement.error ?? "Fiber instant payment failed",
        });
        return;
      }

      const tick = ctx.ticks.insertTick({
        id: nanoid(14),
        roomId: record.id,
        participantId: participant.id,
        tickNumber: 1,
        activeDivisor: calc.targetPayers,
        amountShannons: Number(calc.perPersonShareShannons),
        invoiceAddress: invoice.invoiceAddress,
        paymentHash: settlement.paymentHash,
        paymentPreimage: invoice.paymentPreimage,
        status: "success",
        latencyMs: settlement.latencyMs,
      });

      // Immediately release pool slot so groups > 5 can split sequentially
      const settledParticipant = ctx.participants.markLeft(participant.id)!;
      ctx.pool.releaseSlot(participant.poolSlot);

      const roomTotals = ctx.ticks.getRoomTotals(record.id);
      const paidCount = roomTotals.settledTicksCount;
      const expectedPayers = calc.expectedParticipantPayers;
      const completed = paidCount >= expectedPayers;
      const receiptUrl = `/receipt/${record.id}`;

      const snapshotSplit = toLiveSplitSnapshot(
        calculateLiveSplit({
          ratePerMinShannons: 0,
          activeParticipants: 0,
          includeHostInSplit: record.includeHostInSplit,
        })
      );

      ctx.broadcastToRoom?.(record.id, {
        type: "participant_updated",
        participant: toPublicParticipant({
          ...settledParticipant,
          totalPaidShannons: Number(calc.perPersonShareShannons),
          settledTicksCount: 1,
        }),
        liveSplit: snapshotSplit,
      });

      ctx.broadcastToRoom?.(record.id, {
        type: "tick_settled",
        tick,
        totals: roomTotals,
        liveSplit: snapshotSplit,
      });

      if (completed) {
        const remainingActive = ctx.participants.markAllLeftByRoom(record.id);
        for (const p of remainingActive) {
          ctx.pool.releaseSlot(p.poolSlot);
        }
        ctx.rooms.endRoom(record.id);
        ctx.broadcastToRoom?.(record.id, {
          type: "room_ended",
          receiptUrl,
          totals: roomTotals,
        });
      }

      res.json({
        tick,
        roomTotals,
        paidCount,
        expectedPayers,
        completed,
        receiptUrl,
      });
    } catch (err) {
      next(err);
    } finally {
      if (lockedParticipantId) {
        instantPayInFlight.delete(lockedParticipantId);
      }
    }
  });

  // GET /api/rooms/:id/payout-summary — Revenue split & withdrawal status
  router.get("/:id/payout-summary", (req, res, next) => {
    try {
      const record = ctx.rooms.findById(req.params.id);
      if (!record) {
        res.status(404).json({ error: "Room not found" });
        return;
      }
      res.json(buildRoomPayoutSummary(ctx, record));
    } catch (err) {
      next(err);
    }
  });

  // POST /api/rooms/:id/withdraw — Host withdraws net payout to own wallet or merchant address
  router.post("/:id/withdraw", async (req, res, next) => {
    try {
      if (!ctx.treasury || !ctx.payouts) {
        res.status(503).json({ error: "Treasury service is not available" });
        return;
      }

      const record = ctx.rooms.findById(req.params.id);
      if (!record) {
        res.status(404).json({ error: "Room not found" });
        return;
      }

      const hostToken = getHeaderToken(req.headers["x-host-token"]);
      if (!hostToken || hostToken !== record.hostToken) {
        res.status(403).json({ error: "Only the room host can withdraw funds." });
        return;
      }

      const parsed = roomWithdrawSchema.parse(req.body ?? {});
      const recipientAddress = parsed.merchantAddress ?? record.hostWalletAddress;
      if (!recipientAddress) {
        res.status(400).json({
          error: "No destination wallet address found. Provide a CKB address to withdraw.",
        });
        return;
      }

      const recipientLabel = parsed.merchantAddress
        ? parsed.merchantLabel ?? "Merchant Payout"
        : "Host Wallet";

      const summary = buildRoomPayoutSummary(ctx, record);
      if (summary.alreadyWithdrawn) {
        res.status(409).json({
          error: "This room's payout has already been sent.",
          payout: summary.payout,
        });
        return;
      }

      if (summary.grossCollectedShannons <= 0) {
        res.status(400).json({
          error: "No payments have been collected in this room yet.",
        });
        return;
      }

      if (summary.hostNetPayoutShannons < MIN_CKB_L1_PAYOUT_SHANNONS) {
        res.status(400).json({
          error:
            "Minimum CKB wallet payout is 61 CKB (required by the CKB network).",
        });
        return;
      }

      let pendingPayout;
      try {
        pendingPayout = ctx.payouts.createPendingRoomPayoutAtomic({
          id: nanoid(14),
          roomId: record.id,
          recipientAddress,
          recipientLabel,
          grossShannons: summary.grossCollectedShannons,
          platformFeeShannons: summary.platformFeeShannons,
          netPayoutShannons: summary.hostNetPayoutShannons,
        });
      } catch (err) {
        if (err instanceof RoomAlreadyWithdrawnError) {
          res.status(409).json({
            error: "This room's payout has already been sent or is in progress.",
          });
          return;
        }
        throw err;
      }

      try {
        const sent = await ctx.treasury.sendCkbPayout(
          recipientAddress,
          BigInt(summary.hostNetPayoutShannons)
        );
        const finalPayout = ctx.payouts.markSent(pendingPayout.id, sent.txHash);
        res.json({
          payout: finalPayout,
          txHash: sent.txHash,
          explorerUrl: sent.explorerUrl,
          payoutSummary: buildRoomPayoutSummary(ctx, record),
        });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to send CKB payout.";
        ctx.payouts.markFailed(pendingPayout.id, msg);
        const status = err instanceof TreasuryConfigError ? 503 : 502;
        res.status(status).json({ error: msg });
      }
    } catch (err) {
      next(err);
    }
  });

  return router;
}
