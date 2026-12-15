export type RoomType = "universal" | "shared_ai" | "instant_split";
export type RoomStatus = "active" | "ended";
export type WalletMode = "ccc_bridge" | "guest_pool" | "byon_rpc";
export type ParticipantStatus = "paying" | "grace_warning" | "left";
export type TickStatus = "success" | "failed";
export type AiRole = "user" | "assistant";

export interface Room {
  id: string;
  title: string;
  roomType: RoomType;
  ratePerMinShannons: number;
  totalBillShannons: number | null;
  targetPayers: number | null;
  includeHostInSplit: boolean;
  maxParticipants: number;
  hasPassword: boolean;
  resourceUrl: string | null;
  resourceNotes: string | null;
  hostName: string;
  hostWalletAddress: string | null;
  status: RoomStatus;
  createdAt: number;
  endedAt: number | null;
}

export interface Participant {
  id: string;
  roomId: string;
  displayName: string;
  walletMode: WalletMode;
  ckbAddress: string | null;
  fiberNodeId: string;
  poolSlot: string | null;
  status: ParticipantStatus;
  consecutiveFailures: number;
  joinedAt: number;
  leftAt: number | null;
  lastHeartbeatAt: number;
  totalPaidShannons?: number;
  settledTicksCount?: number;
}

export interface PaymentTick {
  id: string;
  roomId: string;
  participantId: string;
  participantName?: string;
  tickNumber: number;
  activeDivisor: number;
  amountShannons: number;
  invoiceAddress: string;
  paymentHash: string;
  paymentPreimage: string;
  status: TickStatus;
  errorMessage: string | null;
  latencyMs: number | null;
  createdAt: number;
}

export interface AiMessage {
  id: string;
  roomId: string;
  senderParticipantId: string | null;
  senderName: string;
  role: AiRole;
  content: string;
  createdAt: number;
}

export interface LiveSplitSnapshot {
  activeParticipants: number;
  includeHostInSplit: boolean;
  divisor: number;
  perMinShannons: number;
  tickShannons: number;
  tickHex: string;
}

export interface RoomTotals {
  totalSettledShannons: number;
  settledTicksCount: number;
  failedTicksCount: number;
}

export interface GatedResource {
  resourceUrl: string | null;
  resourceNotes: string | null;
}

export interface ClusterHealth {
  ok: boolean;
  network: "testnet";
  currency: "Fibt";
  hostNodeId: string | null;
  totalSlots: number;
  availableSlots: number;
  readyChannels: number;
  ckbUsdRate: number;
}

export type WsClientEvent = {
  type: "heartbeat";
  timestamp: number;
};

export type WsServerEvent =
  | {
      type: "room_snapshot";
      room: Room;
      participants: Participant[];
      liveSplit: LiveSplitSnapshot;
      totals: RoomTotals;
      recentTicks: PaymentTick[];
      aiMessages: AiMessage[];
      gatedResource: GatedResource | null;
    }
  | {
      type: "participant_joined";
      participant: Participant;
      liveSplit: LiveSplitSnapshot;
    }
  | {
      type: "participant_updated";
      participant: Participant;
      liveSplit: LiveSplitSnapshot;
    }
  | {
      type: "participant_left";
      participantId: string;
      reason: "left" | "kicked" | "disconnected" | "payment_failed" | "room_ended";
      liveSplit: LiveSplitSnapshot;
    }
  | {
      type: "settings_updated";
      includeHostInSplit: boolean;
      liveSplit: LiveSplitSnapshot;
    }
  | {
      type: "tick_settled";
      tick: PaymentTick;
      totals: RoomTotals;
      liveSplit: LiveSplitSnapshot;
    }
  | {
      type: "tick_failed";
      participantId: string;
      consecutiveFailures: number;
      error: string;
    }
  | {
      type: "ai_message";
      message: AiMessage;
    }
  | {
      type: "room_ended";
      receiptUrl: string;
      totals: RoomTotals;
    };

export type DepositProvider = "ckb_ccc" | "card_fiat";
export type DepositStatus = "pending" | "confirmed" | "failed";
export type PayoutStatus = "pending" | "sent" | "failed";

export interface UserBalance {
  walletAddress: string;
  availableShannons: number;
  lockedShannons: number;
  updatedAt: number;
}

export interface DepositRecord {
  id: string;
  walletAddress: string;
  txHash: string;
  amountShannons: number;
  provider: DepositProvider;
  status: DepositStatus;
  createdAt: number;
  confirmedAt: number | null;
}

export interface PayoutRecord {
  id: string;
  roomId: string | null;
  recipientAddress: string;
  recipientLabel: string;
  grossShannons: number;
  platformFeeShannons: number;
  netPayoutShannons: number;
  txHash: string | null;
  explorerUrl?: string | null;
  status: PayoutStatus;
  errorMessage: string | null;
  createdAt: number;
}

export interface RoomPayoutSummary {
  roomId: string;
  grossCollectedShannons: number;
  platformFeeShannons: number;
  hostNetPayoutShannons: number;
  feeBps: number;
  feePercent: number;
  hostWalletAddress: string | null;
  alreadyWithdrawn: boolean;
  canWithdraw: boolean;
  minWithdrawShannons: number;
  payout: PayoutRecord | null;
}
