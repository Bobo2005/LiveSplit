import { calculateLiveSplit, toLiveSplitSnapshot } from "@livesplit/shared";
import type { AppContext } from "../context.js";

export class HeartbeatMonitor {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly ctx: AppContext,
    private readonly sweepIntervalMs = 2_000,
    private readonly offlineTimeoutMs = 10_000
  ) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.sweep();
    }, this.sweepIntervalMs);
    console.log(
      `[HeartbeatMonitor] Started (${this.sweepIntervalMs}ms sweep, ${this.offlineTimeoutMs}ms offline timeout)`
    );
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  sweep(now = Date.now()): string[] {
    const cutoff = now - this.offlineTimeoutMs;
    const staleParticipants =
      this.ctx.participants.findOfflineActiveParticipants(cutoff);

    const removedIds: string[] = [];

    for (const participant of staleParticipants) {
      const room = this.ctx.rooms.findById(participant.roomId);
      if (!room || room.status !== "active" || room.roomType === "instant_split") {
        continue;
      }

      this.ctx.participants.markLeft(participant.id, now);
      this.ctx.pool.releaseSlot(participant.poolSlot);
      removedIds.push(participant.id);

      const remaining = this.ctx.participants.findActiveByRoom(room.id);
      if (remaining.length === 0) {
        this.ctx.stopRoomTicking?.(room.id);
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
        reason: "disconnected",
        liveSplit: rebalancedSplit,
      });

      console.log(
        `[HeartbeatMonitor] Auto-removed offline participant ${participant.displayName} (${participant.id}) from room ${room.id}`
      );
    }

    return removedIds;
  }
}
