import type {
  AiMessage,
  ClusterHealth,
  DepositRecord,
  LiveSplitSnapshot,
  Participant,
  PaymentTick,
  PayoutRecord,
  Room,
  RoomPayoutSummary,
  RoomTotals,
  RoomType,
  UserBalance,
  WalletMode,
} from "@livesplit/shared";

export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"
).replace(/\/$/, "");

export const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:4000/ws";

export const CKB_USD_RATE = Number(
  process.env.NEXT_PUBLIC_CKB_USD_RATE ?? "0.01"
);

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    details?: Array<{ path: string; message: string }>;
  };

  if (!res.ok) {
    const detail = data.details?.[0]?.message;
    throw new ApiError(
      detail ? `${data.error ?? "Error"}: ${detail}` : data.error ?? `HTTP ${res.status}`,
      res.status
    );
  }

  return data as T;
}

export interface ClusterHealthResponse extends ClusterHealth {
  poolBalances?: Array<{
    slotId: string;
    healthy: boolean;
    available: boolean;
    localBalanceCkb: string;
    remoteBalanceCkb: string;
  }>;
}

export interface CreateRoomPayload {
  title: string;
  roomType: RoomType;
  ratePerMinCkb?: number;
  totalBillCkb?: number;
  targetPayers?: number;
  includeHostInSplit: boolean;
  maxParticipants?: number;
  password?: string;
  resourceUrl?: string;
  resourceNotes?: string;
  hostName: string;
  hostWalletAddress?: string | null;
}

export interface CreateRoomResponse {
  room: Room;
  hostToken: string;
  joinUrl: string;
}

export interface InstantSplitMeta {
  totalBillShannons: number;
  targetPayers: number;
  expectedParticipantPayers: number;
  perPersonShareShannons: number;
  perPersonShareHex: string;
  paidCount: number;
}

export interface GetRoomResponse {
  room: Room;
  activeParticipantsCount: number;
  liveSplit: LiveSplitSnapshot | null;
  projectedJoinSplit: LiveSplitSnapshot | null;
  instantSplit: InstantSplitMeta | null;
  totals: RoomTotals;
  availablePoolSlots: number;
}

export interface JoinRoomPayload {
  displayName: string;
  walletMode: WalletMode;
  ckbAddress?: string | null;
  byonRpcUrl?: string | null;
  password?: string;
}

export interface JoinRoomResponse {
  participant: Participant;
  sessionToken: string;
  liveSplit: LiveSplitSnapshot;
}

export interface PayInstantResponse {
  tick: PaymentTick;
  roomTotals: RoomTotals;
  paidCount: number;
  expectedPayers: number;
  completed: boolean;
  receiptUrl: string;
}

export interface ReceiptParticipantSummary extends Participant {
  durationMs: number;
  totalPaidShannons: number;
  settledTicksCount: number;
  failedTicksCount: number;
  avgRatePerMinShannons: number;
}

export interface ReceiptResponse {
  room: Room;
  ckbUsdRate: number;
  durationMs: number;
  totals: RoomTotals;
  participants: ReceiptParticipantSummary[];
  ticks: PaymentTick[];
  payoutSummary?: RoomPayoutSummary;
}

export interface RoomHistoryItem {
  room: Room;
  totals: RoomTotals;
  participantsCount: number;
  activeParticipantsCount: number;
  canViewReceipt?: boolean;
  payoutSummary?: RoomPayoutSummary;
}

export interface RecentProofItem extends PaymentTick {
  roomTitle?: string;
}

export interface WalletConfigResponse {
  treasuryAddress: string | null;
  platformFeeBps: number;
  platformFeePercent: number;
  minPayoutShannons: number;
}

export interface WalletBalanceResponse {
  balance: UserBalance;
  deposits: DepositRecord[];
  payouts: PayoutRecord[];
}

export const api = {
  health: () => request<ClusterHealthResponse>("/api/health"),

  listRooms: (walletAddress?: string | null) =>
    request<{ rooms: RoomHistoryItem[] }>("/api/rooms", {
      headers: walletAddress ? { "x-wallet-address": walletAddress } : undefined,
    }),

  listRecentProofs: (walletAddress?: string | null) =>
    request<{ proofs: RecentProofItem[] }>("/api/receipts", {
      headers: walletAddress ? { "x-wallet-address": walletAddress } : undefined,
    }),

  createRoom: (payload: CreateRoomPayload) =>
    request<CreateRoomResponse>("/api/rooms", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getRoom: (roomId: string, tokens?: { hostToken?: string; sessionToken?: string }) =>
    request<GetRoomResponse>(`/api/rooms/${roomId}`, {
      headers: {
        ...(tokens?.hostToken ? { "x-host-token": tokens.hostToken } : {}),
        ...(tokens?.sessionToken ? { "x-session-token": tokens.sessionToken } : {}),
      },
    }),

  joinRoom: (roomId: string, payload: JoinRoomPayload) =>
    request<JoinRoomResponse>(`/api/rooms/${roomId}/join`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  leaveRoom: (roomId: string, sessionToken: string) =>
    request<{ ok: boolean; participantId: string; receiptUrl: string }>(
      `/api/rooms/${roomId}/leave`,
      {
        method: "POST",
        headers: { "x-session-token": sessionToken },
      }
    ),

  updateSettings: (
    roomId: string,
    hostToken: string,
    includeHostInSplit: boolean
  ) =>
    request<{ room: Room; liveSplit: LiveSplitSnapshot }>(
      `/api/rooms/${roomId}/settings`,
      {
        method: "PATCH",
        headers: { "x-host-token": hostToken },
        body: JSON.stringify({ includeHostInSplit }),
      }
    ),

  kickParticipant: (roomId: string, hostToken: string, participantId: string) =>
    request<{ ok: boolean }>(`/api/rooms/${roomId}/kick`, {
      method: "POST",
      headers: { "x-host-token": hostToken },
      body: JSON.stringify({ participantId }),
    }),

  endRoom: (roomId: string, hostToken: string) =>
    request<{ room: Room; receiptUrl: string; totals: RoomTotals }>(
      `/api/rooms/${roomId}/end`,
      {
        method: "POST",
        headers: { "x-host-token": hostToken },
      }
    ),

  payInstant: (roomId: string, sessionToken: string) =>
    request<PayInstantResponse>(`/api/rooms/${roomId}/pay-instant`, {
      method: "POST",
      headers: { "x-session-token": sessionToken },
    }),

  sendAiPrompt: (
    roomId: string,
    prompt: string,
    auth: { hostToken?: string; sessionToken?: string }
  ) =>
    request<{ userMessage: AiMessage; assistantMessage: AiMessage }>(
      `/api/rooms/${roomId}/ai`,
      {
        method: "POST",
        headers: {
          ...(auth.hostToken ? { "x-host-token": auth.hostToken } : {}),
          ...(auth.sessionToken ? { "x-session-token": auth.sessionToken } : {}),
        },
        body: JSON.stringify({ prompt }),
      }
    ),

  getReceipt: (
    roomId: string,
    auth?: {
      walletAddress?: string | null;
      hostToken?: string | null;
      sessionToken?: string | null;
    }
  ) =>
    request<ReceiptResponse>(`/api/receipts/${roomId}`, {
      headers: {
        ...(auth?.walletAddress ? { "x-wallet-address": auth.walletAddress } : {}),
        ...(auth?.hostToken ? { "x-host-token": auth.hostToken } : {}),
        ...(auth?.sessionToken ? { "x-session-token": auth.sessionToken } : {}),
      },
    }),

  getWalletConfig: () => request<WalletConfigResponse>("/api/wallet/config"),

  getWalletBalance: (address: string) =>
    request<WalletBalanceResponse>(
      `/api/wallet/balance/${encodeURIComponent(address)}`
    ),

  verifyWalletDeposit: (walletAddress: string, txHash: string) =>
    request<{ deposit: DepositRecord; balance: UserBalance }>(
      "/api/wallet/deposit/verify",
      {
        method: "POST",
        body: JSON.stringify({ walletAddress, txHash }),
      }
    ),

  withdrawWalletBalance: (walletAddress: string, amountCkb?: number) =>
    request<{
      payout: PayoutRecord;
      balance: UserBalance;
      txHash: string;
      explorerUrl: string;
    }>("/api/wallet/withdraw", {
      method: "POST",
      body: JSON.stringify({
        walletAddress,
        ...(amountCkb !== undefined ? { amountCkb } : {}),
      }),
    }),

  getRoomPayoutSummary: (roomId: string) =>
    request<RoomPayoutSummary>(`/api/rooms/${roomId}/payout-summary`),

  withdrawRoomPayout: (
    roomId: string,
    hostToken: string,
    options?: { merchantAddress?: string; merchantLabel?: string }
  ) =>
    request<{
      payout: PayoutRecord;
      txHash: string;
      explorerUrl: string;
      payoutSummary: RoomPayoutSummary;
    }>(`/api/rooms/${roomId}/withdraw`, {
      method: "POST",
      headers: { "x-host-token": hostToken },
      body: JSON.stringify(options ?? {}),
    }),
};
