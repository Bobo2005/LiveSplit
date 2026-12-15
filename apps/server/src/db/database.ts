import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export type SqliteDb = DatabaseSync;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  room_type TEXT NOT NULL CHECK (room_type IN ('universal', 'shared_ai', 'instant_split')),
  rate_per_min_shannons INTEGER NOT NULL DEFAULT 0,
  total_bill_shannons INTEGER,
  target_payers INTEGER,
  include_host_in_split INTEGER NOT NULL DEFAULT 0,
  max_participants INTEGER NOT NULL DEFAULT 5,
  password_hash TEXT,
  resource_url TEXT,
  resource_notes TEXT,
  host_name TEXT NOT NULL,
  host_wallet_address TEXT,
  host_token TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'ended')) DEFAULT 'active',
  created_at INTEGER NOT NULL,
  ended_at INTEGER
);

CREATE TABLE IF NOT EXISTS participants (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  wallet_mode TEXT NOT NULL CHECK (wallet_mode IN ('ccc_bridge', 'guest_pool', 'byon_rpc')),
  ckb_address TEXT,
  fiber_node_id TEXT NOT NULL,
  pool_slot TEXT,
  byon_rpc_url TEXT,
  session_token TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('paying', 'grace_warning', 'left')) DEFAULT 'paying',
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  joined_at INTEGER NOT NULL,
  left_at INTEGER,
  last_heartbeat_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS payment_ticks (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  tick_number INTEGER NOT NULL,
  active_divisor INTEGER NOT NULL,
  amount_shannons INTEGER NOT NULL,
  invoice_address TEXT NOT NULL,
  payment_hash TEXT NOT NULL,
  payment_preimage TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
  error_message TEXT,
  latency_ms INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_messages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  sender_participant_id TEXT REFERENCES participants(id) ON DELETE SET NULL,
  sender_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS user_balances (
  wallet_address TEXT PRIMARY KEY,
  available_shannons INTEGER NOT NULL DEFAULT 0,
  locked_shannons INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS deposits (
  id TEXT PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  tx_hash TEXT NOT NULL UNIQUE,
  amount_shannons INTEGER NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('ckb_ccc', 'card_fiat')) DEFAULT 'ckb_ccc',
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'failed')) DEFAULT 'confirmed',
  created_at INTEGER NOT NULL,
  confirmed_at INTEGER
);

CREATE TABLE IF NOT EXISTS payouts (
  id TEXT PRIMARY KEY,
  room_id TEXT REFERENCES rooms(id) ON DELETE SET NULL,
  recipient_address TEXT NOT NULL,
  recipient_label TEXT NOT NULL,
  gross_shannons INTEGER NOT NULL,
  platform_fee_shannons INTEGER NOT NULL,
  net_payout_shannons INTEGER NOT NULL,
  tx_hash TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'failed')) DEFAULT 'pending',
  error_message TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_participants_room ON participants(room_id, status);
CREATE INDEX IF NOT EXISTS idx_ticks_room ON payment_ticks(room_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ticks_participant ON payment_ticks(participant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ai_room ON ai_messages(room_id, created_at);
CREATE INDEX IF NOT EXISTS idx_deposits_wallet ON deposits(wallet_address, created_at);
CREATE INDEX IF NOT EXISTS idx_payouts_room ON payouts(room_id, status);
`;

export function createDatabase(
  dbPath = process.env.DATABASE_PATH ?? "./data/livesplit.db"
): SqliteDb {
  if (dbPath !== ":memory:") {
    const dir = path.dirname(path.resolve(dbPath));
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA_SQL);
  return db;
}
