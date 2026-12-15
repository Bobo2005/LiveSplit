import type { PaymentTick, RoomTotals, TickStatus } from "@livesplit/shared";
import type { SqliteDb } from "../database.js";

interface PaymentTickRow {
  id: string;
  room_id: string;
  participant_id: string;
  participant_name?: string;
  tick_number: number;
  active_divisor: number;
  amount_shannons: number;
  invoice_address: string;
  payment_hash: string;
  payment_preimage: string;
  status: TickStatus;
  error_message: string | null;
  latency_ms: number | null;
  created_at: number;
}

export interface InsertTickInput {
  id: string;
  roomId: string;
  participantId: string;
  tickNumber: number;
  activeDivisor: number;
  amountShannons: number;
  invoiceAddress: string;
  paymentHash: string;
  paymentPreimage: string;
  status: TickStatus;
  errorMessage?: string | null;
  latencyMs?: number | null;
  createdAt?: number;
}

export interface ParticipantTotals {
  participantId: string;
  totalPaidShannons: number;
  settledTicksCount: number;
  failedTicksCount: number;
}

function rowToTick(row: PaymentTickRow): PaymentTick {
  return {
    id: row.id,
    roomId: row.room_id,
    participantId: row.participant_id,
    participantName: row.participant_name,
    tickNumber: row.tick_number,
    activeDivisor: row.active_divisor,
    amountShannons: row.amount_shannons,
    invoiceAddress: row.invoice_address,
    paymentHash: row.payment_hash,
    paymentPreimage: row.payment_preimage,
    status: row.status,
    errorMessage: row.error_message,
    latencyMs: row.latency_ms,
    createdAt: row.created_at,
  };
}

export class PaymentTickRepository {
  constructor(private readonly db: SqliteDb) {}

  insertTick(input: InsertTickInput): PaymentTick {
    const createdAt = input.createdAt ?? Date.now();
    this.db
      .prepare(
        `INSERT INTO payment_ticks (
          id, room_id, participant_id, tick_number, active_divisor,
          amount_shannons, invoice_address, payment_hash, payment_preimage,
          status, error_message, latency_ms, created_at
        ) VALUES (
          @id, @room_id, @participant_id, @tick_number, @active_divisor,
          @amount_shannons, @invoice_address, @payment_hash, @payment_preimage,
          @status, @error_message, @latency_ms, @created_at
        )`
      )
      .run({
        id: input.id,
        room_id: input.roomId,
        participant_id: input.participantId,
        tick_number: input.tickNumber,
        active_divisor: input.activeDivisor,
        amount_shannons: input.amountShannons,
        invoice_address: input.invoiceAddress,
        payment_hash: input.paymentHash,
        payment_preimage: input.paymentPreimage,
        status: input.status,
        error_message: input.errorMessage ?? null,
        latency_ms: input.latencyMs ?? null,
        created_at: createdAt,
      });

    const row = this.db
      .prepare(
        `SELECT t.*, p.display_name AS participant_name
         FROM payment_ticks t
         LEFT JOIN participants p ON p.id = t.participant_id
         WHERE t.id = ?`
      )
      .get(input.id) as unknown as PaymentTickRow;
    return rowToTick(row);
  }

  listByRoom(roomId: string, limit?: number): PaymentTick[] {
    if (limit !== undefined) {
      const rows = this.db
        .prepare(
          `SELECT t.*, p.display_name AS participant_name
           FROM payment_ticks t
           LEFT JOIN participants p ON p.id = t.participant_id
           WHERE t.room_id = ?
           ORDER BY t.created_at DESC
           LIMIT ?`
        )
        .all(roomId, limit) as unknown as PaymentTickRow[];
      return rows.map(rowToTick).reverse();
    }

    const rows = this.db
      .prepare(
        `SELECT t.*, p.display_name AS participant_name
         FROM payment_ticks t
         LEFT JOIN participants p ON p.id = t.participant_id
         WHERE t.room_id = ?
         ORDER BY t.created_at ASC`
      )
      .all(roomId) as unknown as PaymentTickRow[];
    return rows.map(rowToTick);
  }

  listByParticipant(participantId: string): PaymentTick[] {
    const rows = this.db
      .prepare(
        `SELECT t.*, p.display_name AS participant_name
         FROM payment_ticks t
         LEFT JOIN participants p ON p.id = t.participant_id
         WHERE t.participant_id = ?
         ORDER BY t.created_at ASC`
      )
      .all(participantId) as unknown as PaymentTickRow[];
    return rows.map(rowToTick);
  }

  getRoomTotals(roomId: string): RoomTotals {
    const row = this.db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'success' THEN amount_shannons ELSE 0 END), 0) AS total_settled,
           COALESCE(SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END), 0) AS settled_count,
           COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed_count
         FROM payment_ticks
         WHERE room_id = ?`
      )
      .get(roomId) as {
      total_settled: number;
      settled_count: number;
      failed_count: number;
    };

    return {
      totalSettledShannons: row.total_settled,
      settledTicksCount: row.settled_count,
      failedTicksCount: row.failed_count,
    };
  }

  getParticipantTotals(participantId: string): ParticipantTotals {
    const row = this.db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'success' THEN amount_shannons ELSE 0 END), 0) AS total_paid,
           COALESCE(SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END), 0) AS settled_count,
           COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed_count
         FROM payment_ticks
         WHERE participant_id = ?`
      )
      .get(participantId) as {
      total_paid: number;
      settled_count: number;
      failed_count: number;
    };

    return {
      participantId,
      totalPaidShannons: row.total_paid,
      settledTicksCount: row.settled_count,
      failedTicksCount: row.failed_count,
    };
  }

  getLastSettledTickForParticipant(participantId: string): PaymentTick | null {
    const row = this.db
      .prepare(
        `SELECT t.*, p.display_name AS participant_name
         FROM payment_ticks t
         LEFT JOIN participants p ON p.id = t.participant_id
         WHERE t.participant_id = ? AND t.status = 'success'
         ORDER BY t.created_at DESC
         LIMIT 1`
      )
      .get(participantId) as PaymentTickRow | undefined;
    return row ? rowToTick(row) : null;
  }

  getNextTickNumber(roomId: string): number {
    const row = this.db
      .prepare(
        "SELECT COALESCE(MAX(tick_number), 0) AS max_tick FROM payment_ticks WHERE room_id = ?"
      )
      .get(roomId) as { max_tick: number };
    return row.max_tick + 1;
  }

  listRecentSettled(limit = 30): Array<PaymentTick & { roomTitle?: string }> {
    const rows = this.db
      .prepare(
        `SELECT t.*, p.display_name AS participant_name, r.title AS room_title
         FROM payment_ticks t
         LEFT JOIN participants p ON p.id = t.participant_id
         LEFT JOIN rooms r ON r.id = t.room_id
         WHERE t.status = 'success'
         ORDER BY t.created_at DESC
         LIMIT ?`
      )
      .all(limit) as unknown as Array<PaymentTickRow & { room_title?: string }>;
    return rows.map((row) => ({
      ...rowToTick(row),
      roomTitle: row.room_title,
    }));
  }
}
