import { nanoid } from "nanoid";
import {
  TICK_INTERVAL_MS,
  calculateLiveSplit,
  toLiveSplitSnapshot,
} from "@livesplit/shared";
import type { AppContext } from "../context.js";
import {
  toPublicParticipant,
  type ParticipantRecord,
  type RoomRecord,
} from "../db/index.js";
import { FiberRpcClient } from "../fiber/FiberRpcClient.js";

export class TickEngine {
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly inFlight = new Set<string>();

  constructor(
    private readonly ctx: AppContext,
    private readonly intervalMs = TICK_INTERVAL_MS
  ) {}

  ensureRoomTicking(roomId: string): void {
    if (this.timers.has(roomId)) return;

    const room = this.ctx.rooms.findById(roomId);
    if (!room || room.status !== "active" || room.roomType === "instant_split") {
      return;
    }

    const timer = setInterval(() => {
      void this.executeTick(roomId);
    }, this.intervalMs);

    this.timers.set(roomId, timer);
    console.log(
      `[TickEngine] Started ${this.intervalMs}ms Fiber billing loop for room ${roomId}`
    );
  }

  stopRoomTicking(roomId: string): void {
    const timer = this.timers.get(roomId);
    if (timer) {
      clearInterval(timer);
      this.timers.delete(roomId);
      console.log(`[TickEngine] Stopped billing loop for room ${roomId}`);
    }
  }

  stopAll(): void {
    for (const [roomId, timer] of this.timers.entries()) {
      clearInterval(timer);
      this.timers.delete(roomId);
    }
  }

  async executeTick(roomId: string): Promise<void> {
    if (this.inFlight.has(roomId)) {
      return;
    }

    this.inFlight.add(roomId);
    try {
      const room = this.ctx.rooms.findById(roomId);
      if (!room || room.status !== "active" || room.roomType === "instant_split") {
        this.stopRoomTicking(roomId);
        return;
      }

      const activeParticipants = this.ctx.participants.findActiveByRoom(roomId);
      if (activeParticipants.length === 0) {
        this.stopRoomTicking(roomId);
        return;
      }

      const split = calculateLiveSplit({
        ratePerMinShannons: room.ratePerMinShannons,
        activeParticipants: activeParticipants.length,
        includeHostInSplit: room.includeHostInSplit,
      });
      const liveSplit = toLiveSplitSnapshot(split);
      const tickNumber = this.ctx.ticks.getNextTickNumber(roomId);
      const hostClient = this.ctx.pool.getHostClient();

      await Promise.allSettled(
        activeParticipants.map((participant) =>
          this.settleParticipantTick(
            room,
            participant,
            tickNumber,
            split.divisor,
            split.tickShannons,
            liveSplit,
            hostClient
          )
        )
      );
    } catch (err) {
      console.error(`[TickEngine] Unexpected error in room ${roomId}:`, err);
    } finally {
      this.inFlight.delete(roomId);
    }
  }

  private async settleParticipantTick(
    room: RoomRecord,
    participant: ParticipantRecord,
    tickNumber: number,
    divisor: number,
    tickShannons: bigint,
    liveSplit: ReturnType<typeof toLiveSplitSnapshot>,
    hostClient: FiberRpcClient
  ): Promise<void> {
    const payerClient =
      participant.walletMode === "byon_rpc" && participant.byonRpcUrl
        ? new FiberRpcClient(participant.byonRpcUrl, 4_000)
        : participant.poolSlot
          ? this.ctx.pool.getRpcClientForSlot(participant.poolSlot)
          : null;

    if (!payerClient) {
      this.handleFailure(
        room,
        participant,
        tickNumber,
        divisor,
        Number(tickShannons),
        "",
        "",
        "",
        "No Fiber RPC client available for participant"
      );
      return;
    }

    let invoiceAddress = "";
    let paymentHash = "";
    let paymentPreimage = "";
    let deductedFromBalance = false;

    // For connected-wallet participants, atomically deduct from their LiveSplit balance
    if (
      participant.walletMode === "ccc_bridge" &&
      participant.ckbAddress &&
      this.ctx.balances
    ) {
      const deduction = this.ctx.balances.deductIfSufficient(
        participant.ckbAddress,
        Number(tickShannons)
      );
      if (!deduction.ok) {
        this.handleInsufficientBalance(room, participant, tickNumber, divisor, Number(tickShannons));
        return;
      }
      deductedFromBalance = true;
    }

    try {
      const invoice = await hostClient.newInvoice({
        amountShannons: tickShannons,
        description: `LiveSplit room:${room.id} tick:${tickNumber} payer:${participant.displayName}`,
        expirySeconds: 60,
      });

      invoiceAddress = invoice.invoiceAddress;
      paymentHash = invoice.paymentHash;
      paymentPreimage = invoice.paymentPreimage;

      const settlement = await payerClient.sendPaymentAndConfirm(
        invoice.invoiceAddress,
        4_000
      );

      if (settlement.status === "Success") {
        const updatedParticipant = this.ctx.participants.resetFailures(participant.id);
        const tick = this.ctx.ticks.insertTick({
          id: nanoid(14),
          roomId: room.id,
          participantId: participant.id,
          tickNumber,
          activeDivisor: divisor,
          amountShannons: Number(tickShannons),
          invoiceAddress,
          paymentHash: settlement.paymentHash,
          paymentPreimage,
          status: "success",
          latencyMs: settlement.latencyMs,
        });

        const totals = this.ctx.ticks.getRoomTotals(room.id);

        if (participant.status === "grace_warning" && updatedParticipant) {
          this.ctx.broadcastToRoom?.(room.id, {
            type: "participant_updated",
            participant: toPublicParticipant(updatedParticipant),
            liveSplit,
          });
        }

        this.ctx.broadcastToRoom?.(room.id, {
          type: "tick_settled",
          tick,
          totals,
          liveSplit,
        });
        return;
      }

      if (deductedFromBalance && participant.ckbAddress && this.ctx.balances) {
        this.ctx.balances.credit(participant.ckbAddress, Number(tickShannons));
      }

      this.handleFailure(
        room,
        participant,
        tickNumber,
        divisor,
        Number(tickShannons),
        invoiceAddress,
        paymentHash,
        paymentPreimage,
        settlement.error ?? "Fiber payment failed",
        settlement.latencyMs
      );
    } catch (err) {
      if (deductedFromBalance && participant.ckbAddress && this.ctx.balances) {
        this.ctx.balances.credit(participant.ckbAddress, Number(tickShannons));
      }

      this.handleFailure(
        room,
        participant,
        tickNumber,
        divisor,
        Number(tickShannons),
        invoiceAddress,
        paymentHash,
        paymentPreimage,
        (err as Error).message
      );
    }
  }

  private handleInsufficientBalance(
    room: RoomRecord,
    participant: ParticipantRecord,
    tickNumber: number,
    divisor: number,
    amountShannons: number
  ): void {
    const errorMessage =
      "LiveSplit balance ran out — billing stopped automatically. Top up to rejoin.";

    this.ctx.ticks.insertTick({
      id: nanoid(14),
      roomId: room.id,
      participantId: participant.id,
      tickNumber,
      activeDivisor: divisor,
      amountShannons,
      invoiceAddress: "",
      paymentHash: "",
      paymentPreimage: "",
      status: "failed",
      errorMessage,
      latencyMs: null,
    });

    this.ctx.participants.markLeft(participant.id);
    this.ctx.pool.releaseSlot(participant.poolSlot);

    const remaining = this.ctx.participants.findActiveByRoom(room.id);
    if (remaining.length === 0) {
      this.stopRoomTicking(room.id);
    }

    const rebalancedSplit = toLiveSplitSnapshot(
      calculateLiveSplit({
        ratePerMinShannons: room.ratePerMinShannons,
        activeParticipants: remaining.length,
        includeHostInSplit: room.includeHostInSplit,
      })
    );

    this.ctx.broadcastToRoom?.(room.id, {
      type: "tick_failed",
      participantId: participant.id,
      consecutiveFailures: 2,
      error: errorMessage,
    });

    this.ctx.broadcastToRoom?.(room.id, {
      type: "participant_left",
      participantId: participant.id,
      reason: "payment_failed",
      liveSplit: rebalancedSplit,
    });
  }

  private handleFailure(
    room: RoomRecord,
    participant: ParticipantRecord,
    tickNumber: number,
    divisor: number,
    amountShannons: number,
    invoiceAddress: string,
    paymentHash: string,
    paymentPreimage: string,
    errorMessage: string,
    latencyMs: number | null = null
  ): void {
    this.ctx.ticks.insertTick({
      id: nanoid(14),
      roomId: room.id,
      participantId: participant.id,
      tickNumber,
      activeDivisor: divisor,
      amountShannons,
      invoiceAddress,
      paymentHash,
      paymentPreimage,
      status: "failed",
      errorMessage,
      latencyMs,
    });

    const updated = this.ctx.participants.recordFailure(participant.id);
    if (!updated) return;

    this.ctx.broadcastToRoom?.(room.id, {
      type: "tick_failed",
      participantId: participant.id,
      consecutiveFailures: updated.consecutiveFailures,
      error: errorMessage,
    });

    if (updated.consecutiveFailures >= 2) {
      // 2 consecutive failures -> auto-remove, release slot, rebalance on next tick
      this.ctx.participants.markLeft(participant.id);
      this.ctx.pool.releaseSlot(participant.poolSlot);

      const remaining = this.ctx.participants.findActiveByRoom(room.id);
      if (remaining.length === 0) {
        this.stopRoomTicking(room.id);
      }

      const rebalancedSplit = toLiveSplitSnapshot(
        calculateLiveSplit({
          ratePerMinShannons: room.ratePerMinShannons,
          activeParticipants: remaining.length,
          includeHostInSplit: room.includeHostInSplit,
        })
      );

      this.ctx.broadcastToRoom?.(room.id, {
        type: "participant_left",
        participantId: participant.id,
        reason: "payment_failed",
        liveSplit: rebalancedSplit,
      });
    } else {
      const currentActive = this.ctx.participants.findActiveByRoom(room.id);
      const currentSplit = toLiveSplitSnapshot(
        calculateLiveSplit({
          ratePerMinShannons: room.ratePerMinShannons,
          activeParticipants: currentActive.length,
          includeHostInSplit: room.includeHostInSplit,
        })
      );
      this.ctx.broadcastToRoom?.(room.id, {
        type: "participant_updated",
        participant: toPublicParticipant(updated),
        liveSplit: currentSplit,
      });
    }
  }
}
