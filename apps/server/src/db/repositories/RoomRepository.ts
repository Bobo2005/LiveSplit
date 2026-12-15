import type { Room, RoomStatus, RoomType } from "@livesplit/shared";
import type { SqliteDb } from "../database.js";

export interface RoomRecord extends Room {
  passwordHash: string | null;
  hostToken: string;
}

interface RoomRow {
  id: string;
  title: string;
  room_type: RoomType;
  rate_per_min_shannons: number;
  total_bill_shannons: number | null;
  target_payers: number | null;
  include_host_in_split: number;
  max_participants: number;
  password_hash: string | null;
  resource_url: string | null;
  resource_notes: string | null;
  host_name: string;
  host_wallet_address: string | null;
  host_token: string;
  status: RoomStatus;
  created_at: number;
  ended_at: number | null;
}

export interface CreateRoomInput {
  id: string;
  title: string;
  roomType: RoomType;
  ratePerMinShannons: number;
  totalBillShannons?: number | null;
  targetPayers?: number | null;
  includeHostInSplit: boolean;
  maxParticipants: number;
  passwordHash: string | null;
  resourceUrl: string | null;
  resourceNotes: string | null;
  hostName: string;
  hostWalletAddress: string | null;
  hostToken: string;
  createdAt?: number;
}

function rowToRecord(row: RoomRow): RoomRecord {
  return {
    id: row.id,
    title: row.title,
    roomType: row.room_type,
    ratePerMinShannons: row.rate_per_min_shannons,
    totalBillShannons: row.total_bill_shannons,
    targetPayers: row.target_payers,
    includeHostInSplit: row.include_host_in_split === 1,
    maxParticipants: row.max_participants,
    hasPassword: Boolean(row.password_hash),
    passwordHash: row.password_hash,
    resourceUrl: row.resource_url,
    resourceNotes: row.resource_notes,
    hostName: row.host_name,
    hostWalletAddress: row.host_wallet_address,
    hostToken: row.host_token,
    status: row.status,
    createdAt: row.created_at,
    endedAt: row.ended_at,
  };
}

export function toPublicRoom(record: RoomRecord, includeGated = false): Room {
  return {
    id: record.id,
    title: record.title,
    roomType: record.roomType,
    ratePerMinShannons: record.ratePerMinShannons,
    totalBillShannons: record.totalBillShannons,
    targetPayers: record.targetPayers,
    includeHostInSplit: record.includeHostInSplit,
    maxParticipants: record.maxParticipants,
    hasPassword: record.hasPassword,
    resourceUrl: includeGated ? record.resourceUrl : null,
    resourceNotes: includeGated ? record.resourceNotes : null,
    hostName: record.hostName,
    hostWalletAddress: record.hostWalletAddress,
    status: record.status,
    createdAt: record.createdAt,
    endedAt: record.endedAt,
  };
}

export class RoomRepository {
  constructor(private readonly db: SqliteDb) {}

  create(input: CreateRoomInput): RoomRecord {
    const createdAt = input.createdAt ?? Date.now();
    this.db
      .prepare(
        `INSERT INTO rooms (
          id, title, room_type, rate_per_min_shannons, total_bill_shannons, target_payers,
          include_host_in_split, max_participants, password_hash, resource_url, resource_notes,
          host_name, host_wallet_address, host_token, status, created_at
        ) VALUES (
          @id, @title, @room_type, @rate_per_min_shannons, @total_bill_shannons, @target_payers,
          @include_host_in_split, @max_participants, @password_hash, @resource_url, @resource_notes,
          @host_name, @host_wallet_address, @host_token, 'active', @created_at
        )`
      )
      .run({
        id: input.id,
        title: input.title,
        room_type: input.roomType,
        rate_per_min_shannons: input.ratePerMinShannons,
        total_bill_shannons: input.totalBillShannons ?? null,
        target_payers: input.targetPayers ?? null,
        include_host_in_split: input.includeHostInSplit ? 1 : 0,
        max_participants: input.maxParticipants,
        password_hash: input.passwordHash,
        resource_url: input.resourceUrl,
        resource_notes: input.resourceNotes,
        host_name: input.hostName,
        host_wallet_address: input.hostWalletAddress,
        host_token: input.hostToken,
        created_at: createdAt,
      });

    return this.findById(input.id)!;
  }

  findById(id: string): RoomRecord | null {
    const row = this.db
      .prepare("SELECT * FROM rooms WHERE id = ?")
      .get(id) as RoomRow | undefined;
    return row ? rowToRecord(row) : null;
  }

  updateSettings(id: string, includeHostInSplit: boolean): RoomRecord | null {
    this.db
      .prepare("UPDATE rooms SET include_host_in_split = ? WHERE id = ?")
      .run(includeHostInSplit ? 1 : 0, id);
    return this.findById(id);
  }

  endRoom(id: string, endedAt = Date.now()): RoomRecord | null {
    this.db
      .prepare("UPDATE rooms SET status = 'ended', ended_at = ? WHERE id = ?")
      .run(endedAt, id);
    return this.findById(id);
  }

  listActiveRooms(): RoomRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM rooms WHERE status = 'active' ORDER BY created_at DESC")
      .all() as unknown as RoomRow[];
    return rows.map(rowToRecord);
  }

  listRecentRooms(limit = 50): RoomRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM rooms ORDER BY created_at DESC LIMIT ?")
      .all(limit) as unknown as RoomRow[];
    return rows.map(rowToRecord);
  }
}
