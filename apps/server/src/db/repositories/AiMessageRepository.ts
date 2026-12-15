import type { AiMessage, AiRole } from "@livesplit/shared";
import type { SqliteDb } from "../database.js";

interface AiMessageRow {
  id: string;
  room_id: string;
  sender_participant_id: string | null;
  sender_name: string;
  role: AiRole;
  content: string;
  created_at: number;
}

export interface InsertAiMessageInput {
  id: string;
  roomId: string;
  senderParticipantId: string | null;
  senderName: string;
  role: AiRole;
  content: string;
  createdAt?: number;
}

function rowToMessage(row: AiMessageRow): AiMessage {
  return {
    id: row.id,
    roomId: row.room_id,
    senderParticipantId: row.sender_participant_id,
    senderName: row.sender_name,
    role: row.role,
    content: row.content,
    createdAt: row.created_at,
  };
}

export class AiMessageRepository {
  constructor(private readonly db: SqliteDb) {}

  insertMessage(input: InsertAiMessageInput): AiMessage {
    const createdAt = input.createdAt ?? Date.now();
    this.db
      .prepare(
        `INSERT INTO ai_messages (
          id, room_id, sender_participant_id, sender_name, role, content, created_at
        ) VALUES (
          @id, @room_id, @sender_participant_id, @sender_name, @role, @content, @created_at
        )`
      )
      .run({
        id: input.id,
        room_id: input.roomId,
        sender_participant_id: input.senderParticipantId,
        sender_name: input.senderName,
        role: input.role,
        content: input.content,
        created_at: createdAt,
      });

    const row = this.db
      .prepare("SELECT * FROM ai_messages WHERE id = ?")
      .get(input.id) as unknown as AiMessageRow;
    return rowToMessage(row);
  }

  listByRoom(roomId: string): AiMessage[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM ai_messages WHERE room_id = ? ORDER BY created_at ASC"
      )
      .all(roomId) as unknown as AiMessageRow[];
    return rows.map(rowToMessage);
  }

  listRecentByRoom(roomId: string, limit = 12): AiMessage[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM ai_messages
         WHERE room_id = ?
         ORDER BY created_at DESC
         LIMIT ?`
      )
      .all(roomId, limit) as unknown as AiMessageRow[];
    return rows.map(rowToMessage).reverse();
  }
}
