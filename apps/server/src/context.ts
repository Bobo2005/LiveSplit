import type { WsServerEvent } from "@livesplit/shared";
import type { AiCompletionProvider } from "./ai/AiService.js";
import type { TreasuryProvider } from "./ckb/TreasuryService.js";
import type {
  AiMessageRepository,
  BalanceRepository,
  DepositRepository,
  ParticipantRepository,
  PaymentTickRepository,
  PayoutRepository,
  RoomRepository,
  SqliteDb,
} from "./db/index.js";
import type { NodePoolManager } from "./fiber/NodePoolManager.js";

export interface AppContext {
  db: SqliteDb;
  rooms: RoomRepository;
  participants: ParticipantRepository;
  ticks: PaymentTickRepository;
  aiMessages: AiMessageRepository;
  balances?: BalanceRepository;
  deposits?: DepositRepository;
  payouts?: PayoutRepository;
  treasury?: TreasuryProvider;
  platformFeeBps?: number;
  pool: NodePoolManager;
  aiService?: AiCompletionProvider;
  ckbUsdRate: number;
  frontendOrigin: string;
  // Hooks attached by WsHub (Phase 8) and TickEngine (Phase 9)
  broadcastToRoom?: (roomId: string, event: WsServerEvent) => void;
  sendToParticipant?: (participantId: string, event: WsServerEvent) => void;
  ensureRoomTicking?: (roomId: string) => void;
  stopRoomTicking?: (roomId: string) => void;
}
