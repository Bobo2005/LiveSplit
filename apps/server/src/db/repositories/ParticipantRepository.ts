import type {
  Participant,
  ParticipantStatus,
  WalletMode,
} from "@livesplit/shared";
import type { SqliteDb } from "../database.js";

export interface ParticipantRecord extends Participant {
  byonRpcUrl: string | null;
  sessionToken: string;
}

interface ParticipantRow {
  id: string;
  room_id: string;
  display_name: string;
  wallet_mode: WalletMode;
  ckb_address: string | null;
  fiber_node_id: string;
  pool_slot: string | null;
  byon_rpc_url: string | null;
  session_token: string;
  status: ParticipantStatus;
  consecutive_failures: number;
  joined_at: number;
  left_at: number | null;
  last_heartbeat_at: number;
}

export interface CreateParticipantInput {
  id: string;
  roomId: string;
  displayName: string;
  walletMode: WalletMode;
  ckbAddress: string | null;
  fiberNodeId: string;
  poolSlot: string | null;
  byonRpcUrl: string | null;
  sessionToken: string;
  joinedAt?: number;
}

function rowToRecord(row: ParticipantRow): ParticipantRecord {
  return {
    id: row.id,
    roomId: row.room_id,
    displayName: row.display_name,
    walletMode: row.wallet_mode,
    ckbAddress: row.ckb_address,
    fiberNodeId: row.fiber_node_id,
    poolSlot: row.pool_slot,
    byonRpcUrl: row.byon_rpc_url,
    sessionToken: row.session_token,
    status: row.status,
    consecutiveFailures: row.consecutive_failures,
    joinedAt: row.joined_at,
    leftAt: row.left_at,
    lastHeartbeatAt: row.last_heartbeat_at,
  };
}

export function toPublicParticipant(record: ParticipantRecord): Participant {
  return {
    id: record.id,
    roomId: record.roomId,
    displayName: record.displayName,
    walletMode: record.walletMode,
    ckbAddress: record.ckbAddress,
    fiberNodeId: record.fiberNodeId,
    poolSlot: record.poolSlot,
    status: record.status,
    consecutiveFailures: record.consecutiveFailures,
    joinedAt: record.joinedAt,
    leftAt: record.leftAt,
    lastHeartbeatAt: record.lastHeartbeatAt,
    totalPaidShannons: record.totalPaidShannons,
    settledTicksCount: record.settledTicksCount,
  };
}

export class ParticipantRepository {
  constructor(private readonly db: SqliteDb) {}

  create(input: CreateParticipantInput): ParticipantRecord {
    const now = input.joinedAt ?? Date.now();
    this.db
      .prepare(
        `INSERT INTO participants (
          id, room_id, display_name, wallet_mode, ckb_address,
          fiber_node_id, pool_slot, byon_rpc_url, session_token,
          status, consecutive_failures, joined_at, last_heartbeat_at
        ) VALUES (
          @id, @room_id, @display_name, @wallet_mode, @ckb_address,
          @fiber_node_id, @pool_slot, @byon_rpc_url, @session_token,
          'paying', 0, @joined_at, @last_heartbeat_at
        )`
      )
      .run({
        id: input.id,
        room_id: input.roomId,
        display_name: input.displayName,
        wallet_mode: input.walletMode,
        ckb_address: input.ckbAddress,
        fiber_node_id: input.fiberNodeId,
        pool_slot: input.poolSlot,
        byon_rpc_url: input.byonRpcUrl,
        session_token: input.sessionToken,
        joined_at: now,
        last_heartbeat_at: now,
      });

    return this.findById(input.id)!;
  }

  findById(id: string): ParticipantRecord | null {
    const row = this.db
      .prepare("SELECT * FROM participants WHERE id = ?")
      .get(id) as ParticipantRow | undefined;
    return row ? rowToRecord(row) : null;
  }

  findBySessionToken(roomId: string, sessionToken: string): ParticipantRecord | null {
    const row = this.db
      .prepare(
        "SELECT * FROM participants WHERE room_id = ? AND session_token = ?"
      )
      .get(roomId, sessionToken) as ParticipantRow | undefined;
    return row ? rowToRecord(row) : null;
  }

  findAllByRoom(roomId: string): ParticipantRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM participants WHERE room_id = ? ORDER BY joined_at ASC")
      .all(roomId) as unknown as ParticipantRow[];
    return rows.map(rowToRecord);
  }

  findActiveByRoom(roomId: string): ParticipantRecord[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM participants WHERE room_id = ? AND status IN ('paying', 'grace_warning') ORDER BY joined_at ASC"
      )
      .all(roomId) as unknown as ParticipantRow[];
    return rows.map(rowToRecord);
  }

  findOfflineActiveParticipants(cutoffTimestamp: number): ParticipantRecord[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM participants WHERE status IN ('paying', 'grace_warning') AND last_heartbeat_at < ?"
      )
      .all(cutoffTimestamp) as unknown as ParticipantRow[];
    return rows.map(rowToRecord);
  }

  updateHeartbeat(id: string, timestamp = Date.now()): void {
    this.db
      .prepare(
        "UPDATE participants SET last_heartbeat_at = ? WHERE id = ? AND status IN ('paying', 'grace_warning')"
      )
      .run(timestamp, id);
  }

  recordFailure(id: string): ParticipantRecord | null {
    this.db
      .prepare(
        `UPDATE participants
         SET consecutive_failures = consecutive_failures + 1,
             status = 'grace_warning'
         WHERE id = ? AND status IN ('paying', 'grace_warning')`
      )
      .run(id);
    return this.findById(id);
  }

  resetFailures(id: string): ParticipantRecord | null {
    this.db
      .prepare(
        `UPDATE participants
         SET consecutive_failures = 0,
             status = 'paying'
         WHERE id = ? AND status IN ('paying', 'grace_warning')`
      )
      .run(id);
    return this.findById(id);
  }

  markLeft(id: string, leftAt = Date.now()): ParticipantRecord | null {
    this.db
      .prepare(
        "UPDATE participants SET status = 'left', left_at = COALESCE(left_at, ?) WHERE id = ?"
      )
      .run(leftAt, id);
    return this.findById(id);
  }

  markAllLeftByRoom(roomId: string, leftAt = Date.now()): ParticipantRecord[] {
    const active = this.findActiveByRoom(roomId);
    this.db
      .prepare(
        `UPDATE participants
         SET status = 'left', left_at = COALESCE(left_at, ?)
         WHERE room_id = ? AND status IN ('paying', 'grace_warning')`
      )
      .run(leftAt, roomId);
    return active;
  }

  cleanupStaleOnBoot(now = Date.now()): number {
    const info = this.db
      .prepare(
        `UPDATE participants
         SET status = 'left', left_at = COALESCE(left_at, ?)
         WHERE status IN ('paying', 'grace_warning')`
      )
      .run(now);
    return Number(info.changes);
  }
}
