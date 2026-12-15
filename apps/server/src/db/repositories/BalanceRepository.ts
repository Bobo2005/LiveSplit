import type { UserBalance } from "@livesplit/shared";
import type { SqliteDb } from "../database.js";

interface BalanceRow {
  wallet_address: string;
  available_shannons: number;
  locked_shannons: number;
  updated_at: number;
}

function rowToBalance(row: BalanceRow): UserBalance {
  return {
    walletAddress: row.wallet_address,
    availableShannons: row.available_shannons,
    lockedShannons: row.locked_shannons,
    updatedAt: row.updated_at,
  };
}

export class BalanceRepository {
  constructor(private readonly db: SqliteDb) {}

  getBalance(walletAddress: string): UserBalance {
    const row = this.db
      .prepare("SELECT * FROM user_balances WHERE wallet_address = ?")
      .get(walletAddress) as BalanceRow | undefined;

    if (row) return rowToBalance(row);

    const now = Date.now();
    this.db
      .prepare(
        `INSERT OR IGNORE INTO user_balances (wallet_address, available_shannons, locked_shannons, updated_at)
         VALUES (?, 0, 0, ?)`
      )
      .run(walletAddress, now);

    return {
      walletAddress,
      availableShannons: 0,
      lockedShannons: 0,
      updatedAt: now,
    };
  }

  credit(walletAddress: string, amountShannons: number): UserBalance {
    if (amountShannons <= 0) {
      throw new Error("Credit amount must be positive");
    }
    const now = Date.now();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db
        .prepare(
          `INSERT INTO user_balances (wallet_address, available_shannons, locked_shannons, updated_at)
           VALUES (?, ?, 0, ?)
           ON CONFLICT(wallet_address) DO UPDATE SET
             available_shannons = available_shannons + excluded.available_shannons,
             updated_at = excluded.updated_at`
        )
        .run(walletAddress, amountShannons, now);
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
    return this.getBalance(walletAddress);
  }

  /**
   * Atomically deducts `amountShannons` from `available_shannons` ONLY if
   * sufficient balance exists. Returns `{ ok: false }` without modifying the
   * row when balance is insufficient (prevents overdraft / double-spend).
   */
  deductIfSufficient(
    walletAddress: string,
    amountShannons: number
  ): { ok: boolean; balance: UserBalance } {
    if (amountShannons <= 0) {
      return { ok: true, balance: this.getBalance(walletAddress) };
    }
    const now = Date.now();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = this.db
        .prepare(
          `UPDATE user_balances
           SET available_shannons = available_shannons - ?, updated_at = ?
           WHERE wallet_address = ? AND available_shannons >= ?`
        )
        .run(amountShannons, now, walletAddress, amountShannons);
      this.db.exec("COMMIT");
      const balance = this.getBalance(walletAddress);
      return { ok: Number(result.changes) > 0, balance };
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  /**
   * Moves `amountShannons` from `available_shannons` -> `locked_shannons`
   * while an on-chain withdrawal transaction is in flight.
   */
  reserveWithdrawal(
    walletAddress: string,
    amountShannons: number
  ): { ok: boolean; balance: UserBalance } {
    if (amountShannons <= 0) {
      return { ok: false, balance: this.getBalance(walletAddress) };
    }
    const now = Date.now();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = this.db
        .prepare(
          `UPDATE user_balances
           SET available_shannons = available_shannons - ?,
               locked_shannons = locked_shannons + ?,
               updated_at = ?
           WHERE wallet_address = ? AND available_shannons >= ?`
        )
        .run(amountShannons, amountShannons, now, walletAddress, amountShannons);
      this.db.exec("COMMIT");
      return { ok: Number(result.changes) > 0, balance: this.getBalance(walletAddress) };
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  finalizeWithdrawal(walletAddress: string, amountShannons: number): UserBalance {
    const now = Date.now();
    this.db
      .prepare(
        `UPDATE user_balances
         SET locked_shannons = MAX(0, locked_shannons - ?), updated_at = ?
         WHERE wallet_address = ?`
      )
      .run(amountShannons, now, walletAddress);
    return this.getBalance(walletAddress);
  }

  revertWithdrawal(walletAddress: string, amountShannons: number): UserBalance {
    const now = Date.now();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db
        .prepare(
          `UPDATE user_balances
           SET available_shannons = available_shannons + ?,
               locked_shannons = MAX(0, locked_shannons - ?),
               updated_at = ?
           WHERE wallet_address = ?`
        )
        .run(amountShannons, amountShannons, now, walletAddress);
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
    return this.getBalance(walletAddress);
  }
}
