import type { PayoutRecord, PayoutStatus } from "@livesplit/shared";
import type { SqliteDb } from "../database.js";

interface PayoutRow {
  id: string;
  room_id: string | null;
  recipient_address: string;
  recipient_label: string;
  gross_shannons: number;
  platform_fee_shannons: number;
  net_payout_shannons: number;
  tx_hash: string | null;
  status: PayoutStatus;
  error_message: string | null;
  created_at: number;
}

export function buildExplorerTxUrl(txHash: string | null): string | null {
  if (!txHash) return null;
  return `https://pudge.explorer.nervos.org/transaction/${txHash}`;
}

function rowToPayout(row: PayoutRow): PayoutRecord {
  return {
    id: row.id,
    roomId: row.room_id,
    recipientAddress: row.recipient_address,
    recipientLabel: row.recipient_label,
    grossShannons: row.gross_shannons,
    platformFeeShannons: row.platform_fee_shannons,
    netPayoutShannons: row.net_payout_shannons,
    txHash: row.tx_hash,
    explorerUrl: buildExplorerTxUrl(row.tx_hash),
    status: row.status,
    errorMessage: row.error_message,
    createdAt: row.created_at,
  };
}

export class RoomAlreadyWithdrawnError extends Error {
  constructor(roomId: string) {
    super(`Room ${roomId} has already been paid out or has a payout in progress.`);
    this.name = "RoomAlreadyWithdrawnError";
  }
}

export class PayoutRepository {
  constructor(private readonly db: SqliteDb) {}

  findById(id: string): PayoutRecord | null {
    const row = this.db
      .prepare("SELECT * FROM payouts WHERE id = ?")
      .get(id) as PayoutRow | undefined;
    return row ? rowToPayout(row) : null;
  }

  findActiveOrSentByRoom(roomId: string): PayoutRecord | null {
    const row = this.db
      .prepare(
        `SELECT * FROM payouts
         WHERE room_id = ? AND status IN ('sent', 'pending')
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(roomId) as PayoutRow | undefined;
    return row ? rowToPayout(row) : null;
  }

  listByRecipient(recipientAddress: string, limit = 20): PayoutRecord[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM payouts WHERE recipient_address = ? ORDER BY created_at DESC LIMIT ?"
      )
      .all(recipientAddress, limit) as unknown as PayoutRow[];
    return rows.map(rowToPayout);
  }

  /**
   * Atomically claims the single payout slot for `roomId` (status = 'pending')
   * inside BEGIN IMMEDIATE so concurrent withdrawal requests can never double-pay.
   */
  createPendingRoomPayoutAtomic(input: {
    id: string;
    roomId: string;
    recipientAddress: string;
    recipientLabel: string;
    grossShannons: number;
    platformFeeShannons: number;
    netPayoutShannons: number;
  }): PayoutRecord {
    const now = Date.now();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const existing = this.db
        .prepare(
          "SELECT id FROM payouts WHERE room_id = ? AND status IN ('sent', 'pending')"
        )
        .get(input.roomId) as { id: string } | undefined;

      if (existing) {
        throw new RoomAlreadyWithdrawnError(input.roomId);
      }

      this.db
        .prepare(
          `INSERT INTO payouts (
            id, room_id, recipient_address, recipient_label,
            gross_shannons, platform_fee_shannons, net_payout_shannons,
            tx_hash, status, error_message, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'pending', NULL, ?)`
        )
        .run(
          input.id,
          input.roomId,
          input.recipientAddress,
          input.recipientLabel,
          input.grossShannons,
          input.platformFeeShannons,
          input.netPayoutShannons,
          now
        );

      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    return this.findById(input.id)!;
  }

  createWalletWithdrawalPayout(input: {
    id: string;
    recipientAddress: string;
    amountShannons: number;
  }): PayoutRecord {
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO payouts (
          id, room_id, recipient_address, recipient_label,
          gross_shannons, platform_fee_shannons, net_payout_shannons,
          tx_hash, status, error_message, created_at
        ) VALUES (?, NULL, ?, 'Wallet Withdrawal', ?, 0, ?, NULL, 'pending', NULL, ?)`
      )
      .run(
        input.id,
        input.recipientAddress,
        input.amountShannons,
        input.amountShannons,
        now
      );
    return this.findById(input.id)!;
  }

  markSent(id: string, txHash: string): PayoutRecord {
    this.db
      .prepare(
        "UPDATE payouts SET status = 'sent', tx_hash = ?, error_message = NULL WHERE id = ?"
      )
      .run(txHash, id);
    return this.findById(id)!;
  }

  markFailed(id: string, errorMessage: string): PayoutRecord {
    this.db
      .prepare(
        "UPDATE payouts SET status = 'failed', error_message = ? WHERE id = ?"
      )
      .run(errorMessage, id);
    return this.findById(id)!;
  }
}
