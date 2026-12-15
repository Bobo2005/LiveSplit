import type {
  DepositProvider,
  DepositRecord,
  DepositStatus,
  UserBalance,
} from "@livesplit/shared";
import type { SqliteDb } from "../database.js";

interface DepositRow {
  id: string;
  wallet_address: string;
  tx_hash: string;
  amount_shannons: number;
  provider: DepositProvider;
  status: DepositStatus;
  created_at: number;
  confirmed_at: number | null;
}

function rowToDeposit(row: DepositRow): DepositRecord {
  return {
    id: row.id,
    walletAddress: row.wallet_address,
    txHash: row.tx_hash,
    amountShannons: row.amount_shannons,
    provider: row.provider,
    status: row.status,
    createdAt: row.created_at,
    confirmedAt: row.confirmed_at,
  };
}

export class DuplicateDepositError extends Error {
  constructor(txHash: string) {
    super(`Transaction ${txHash} has already been credited.`);
    this.name = "DuplicateDepositError";
  }
}

export class DepositRepository {
  constructor(private readonly db: SqliteDb) {}

  findByTxHash(txHash: string): DepositRecord | null {
    const row = this.db
      .prepare("SELECT * FROM deposits WHERE tx_hash = ?")
      .get(txHash) as DepositRow | undefined;
    return row ? rowToDeposit(row) : null;
  }

  listByWallet(walletAddress: string, limit = 20): DepositRecord[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM deposits WHERE wallet_address = ? ORDER BY created_at DESC LIMIT ?"
      )
      .all(walletAddress, limit) as unknown as DepositRow[];
    return rows.map(rowToDeposit);
  }

  /**
   * Atomically records a confirmed deposit (enforcing UNIQUE tx_hash replay
   * protection) and credits `user_balances.available_shannons` in a single
   * SQLite transaction.
   */
  recordConfirmedDepositAtomic(input: {
    id: string;
    walletAddress: string;
    txHash: string;
    amountShannons: number;
    provider?: DepositProvider;
  }): { deposit: DepositRecord; balance: UserBalance } {
    const now = Date.now();
    const provider: DepositProvider = input.provider ?? "ckb_ccc";

    this.db.exec("BEGIN IMMEDIATE");
    try {
      const existing = this.db
        .prepare("SELECT id FROM deposits WHERE tx_hash = ?")
        .get(input.txHash) as { id: string } | undefined;

      if (existing) {
        throw new DuplicateDepositError(input.txHash);
      }

      this.db
        .prepare(
          `INSERT INTO deposits (
            id, wallet_address, tx_hash, amount_shannons, provider, status, created_at, confirmed_at
          ) VALUES (?, ?, ?, ?, ?, 'confirmed', ?, ?)`
        )
        .run(
          input.id,
          input.walletAddress,
          input.txHash,
          input.amountShannons,
          provider,
          now,
          now
        );

      this.db
        .prepare(
          `INSERT INTO user_balances (wallet_address, available_shannons, locked_shannons, updated_at)
           VALUES (?, ?, 0, ?)
           ON CONFLICT(wallet_address) DO UPDATE SET
             available_shannons = available_shannons + excluded.available_shannons,
             updated_at = excluded.updated_at`
        )
        .run(input.walletAddress, input.amountShannons, now);

      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    const deposit = this.findByTxHash(input.txHash)!;
    const balRow = this.db
      .prepare("SELECT * FROM user_balances WHERE wallet_address = ?")
      .get(input.walletAddress) as {
      wallet_address: string;
      available_shannons: number;
      locked_shannons: number;
      updated_at: number;
    };

    return {
      deposit,
      balance: {
        walletAddress: balRow.wallet_address,
        availableShannons: balRow.available_shannons,
        lockedShannons: balRow.locked_shannons,
        updatedAt: balRow.updated_at,
      },
    };
  }
}
