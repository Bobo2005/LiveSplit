import {
  DEFAULT_CKB_USD_RATE,
  formatCkb,
  hexToShannons,
  type ClusterHealth,
} from "@livesplit/shared";
import type { ParticipantRepository } from "../db/repositories/ParticipantRepository.js";
import { FiberRpcClient, isChannelReady } from "./FiberRpcClient.js";

export interface PoolSlotState {
  slotId: string;
  rpcUrl: string;
  rpcClient: FiberRpcClient;
  nodeId: string | null;
  healthy: boolean;
  localBalanceShannons: bigint;
  remoteBalanceShannons: bigint;
  assignedParticipantId: string | null;
  lastError: string | null;
}

export interface AllocatedSlot {
  slotId: string;
  nodeId: string;
  rpcClient: FiberRpcClient;
}

export interface PoolBalanceSummary {
  slotId: string;
  healthy: boolean;
  available: boolean;
  localBalanceCkb: string;
  remoteBalanceCkb: string;
}

export interface ClusterStatusResponse extends ClusterHealth {
  poolBalances: PoolBalanceSummary[];
}

export class PoolExhaustedError extends Error {
  constructor() {
    super(
      "All hosted Fiber testnet wallet slots are currently in use. Please try again shortly or connect your own Fiber node (BYON)."
    );
    this.name = "PoolExhaustedError";
  }
}

export class ByonValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ByonValidationError";
  }
}

function isBlockedInternalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.startsWith("fnn-") ||
    host === "server" ||
    host === "caddy"
  ) {
    return true;
  }

  // IPv4 private / loopback / link-local ranges
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }

  return false;
}

export interface NodePoolManagerOptions {
  hostRpcUrl?: string;
  poolRpcUrls?: string[];
  minChannelBalanceShannons?: bigint;
  ckbUsdRate?: number;
  isProduction?: boolean;
}

export class NodePoolManager {
  private readonly hostClient: FiberRpcClient;
  private readonly slots = new Map<string, PoolSlotState>();
  private readonly minChannelBalanceShannons: bigint;
  private readonly ckbUsdRate: number;
  private readonly isProduction: boolean;
  private hostNodeId: string | null = null;

  constructor(options: NodePoolManagerOptions = {}) {
    const hostUrl =
      options.hostRpcUrl ??
      process.env.FIBER_HOST_RPC_URL ??
      "http://127.0.0.1:8227";

    const poolUrls =
      options.poolRpcUrls ??
      (
        process.env.FIBER_POOL_RPC_URLS ??
        "http://127.0.0.1:8237,http://127.0.0.1:8247,http://127.0.0.1:8257,http://127.0.0.1:8267,http://127.0.0.1:8277"
      )
        .split(",")
        .map((u) => u.trim())
        .filter(Boolean);

    this.hostClient = new FiberRpcClient(hostUrl);
    this.minChannelBalanceShannons =
      options.minChannelBalanceShannons ??
      BigInt(process.env.MIN_CHANNEL_BALANCE_SHANNONS ?? "1000000000");
    this.ckbUsdRate =
      options.ckbUsdRate ??
      Number(process.env.CKB_USD_RATE ?? DEFAULT_CKB_USD_RATE);
    this.isProduction =
      options.isProduction ?? process.env.NODE_ENV === "production";

    poolUrls.forEach((url, index) => {
      const slotId = `fnn-pool-${index + 1}`;
      this.slots.set(slotId, {
        slotId,
        rpcUrl: url,
        rpcClient: new FiberRpcClient(url),
        nodeId: null,
        healthy: false,
        localBalanceShannons: 0n,
        remoteBalanceShannons: 0n,
        assignedParticipantId: null,
        lastError: null,
      });
    });
  }

  getHostClient(): FiberRpcClient {
    return this.hostClient;
  }

  getHostNodeId(): string | null {
    return this.hostNodeId;
  }

  getRpcClientForSlot(slotId: string): FiberRpcClient | null {
    return this.slots.get(slotId)?.rpcClient ?? null;
  }

  async init(participantRepo?: ParticipantRepository): Promise<void> {
    if (participantRepo) {
      const cleaned = participantRepo.cleanupStaleOnBoot();
      if (cleaned > 0) {
        console.log(
          `[NodePoolManager] Cleaned up ${cleaned} stale active participant(s) from prior run.`
        );
      }
    }

    await this.refreshClusterHealth();

    const status = this.getClusterStatus();
    console.log(
      `[NodePoolManager] Host node_id=${status.hostNodeId ?? "OFFLINE"} | Healthy pool slots: ${status.readyChannels}/${status.totalSlots}`
    );
    for (const bal of status.poolBalances) {
      console.log(
        `  - ${bal.slotId}: healthy=${bal.healthy} available=${bal.available} local=${bal.localBalanceCkb} remote=${bal.remoteBalanceCkb}`
      );
    }
  }

  async refreshClusterHealth(): Promise<void> {
    try {
      const hostInfo = await this.hostClient.nodeInfo();
      this.hostNodeId = hostInfo.pubkey ?? hostInfo.node_id ?? null;
    } catch (err) {
      this.hostNodeId = null;
      console.error(
        `[NodePoolManager] Failed to reach fnn-host: ${(err as Error).message}`
      );
    }

    await Promise.all(
      Array.from(this.slots.values()).map(async (slot) => {
        try {
          const [info, channels] = await Promise.all([
            slot.rpcClient.nodeInfo(),
            slot.rpcClient.listChannels(false),
          ]);

          slot.nodeId = info.pubkey ?? info.node_id ?? null;

          const readyChannels = channels.filter((ch) => {
            if (!isChannelReady(ch)) return false;
            if (!this.hostNodeId) return true;
            const peerKey = ch.pubkey ?? ch.peer_id;
            return !peerKey || peerKey === this.hostNodeId;
          });

          const totalLocal = readyChannels.reduce(
            (acc, ch) =>
              acc + (ch.local_balance ? hexToShannons(ch.local_balance) : 0n),
            0n
          );
          const totalRemote = readyChannels.reduce(
            (acc, ch) =>
              acc + (ch.remote_balance ? hexToShannons(ch.remote_balance) : 0n),
            0n
          );

          slot.localBalanceShannons = totalLocal;
          slot.remoteBalanceShannons = totalRemote;
          slot.healthy =
            Boolean(this.hostNodeId) &&
            readyChannels.length > 0 &&
            totalLocal >= this.minChannelBalanceShannons;
          slot.lastError = slot.healthy
            ? null
            : readyChannels.length === 0
              ? "No CHANNEL_READY channel with fnn-host"
              : `Local balance (${formatCkb(totalLocal)}) below minimum threshold`;
        } catch (err) {
          slot.healthy = false;
          slot.lastError = (err as Error).message;
        }
      })
    );
  }

  allocateSlot(participantId: string): AllocatedSlot {
    const candidates = Array.from(this.slots.values())
      .filter((s) => s.healthy && s.assignedParticipantId === null && s.nodeId)
      .sort((a, b) =>
        b.localBalanceShannons > a.localBalanceShannons ? 1 : -1
      );

    const chosen = candidates[0];
    if (!chosen || !chosen.nodeId) {
      throw new PoolExhaustedError();
    }

    chosen.assignedParticipantId = participantId;
    return {
      slotId: chosen.slotId,
      nodeId: chosen.nodeId,
      rpcClient: chosen.rpcClient,
    };
  }

  releaseSlot(slotId: string | null | undefined): void {
    if (!slotId) return;
    const slot = this.slots.get(slotId);
    if (slot) {
      slot.assignedParticipantId = null;
    }
  }

  releaseByParticipant(participantId: string): void {
    for (const slot of this.slots.values()) {
      if (slot.assignedParticipantId === participantId) {
        slot.assignedParticipantId = null;
      }
    }
  }

  async validateByonRpc(
    rpcUrl: string
  ): Promise<{ nodeId: string; rpcClient: FiberRpcClient }> {
    let parsed: URL;
    try {
      parsed = new URL(rpcUrl.trim());
    } catch {
      throw new ByonValidationError("Invalid Fiber RPC URL format.");
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new ByonValidationError("Fiber RPC URL must use http:// or https://.");
    }

    if (this.isProduction && isBlockedInternalHost(parsed.hostname)) {
      throw new ByonValidationError(
        "Internal or loopback Fiber RPC addresses are not permitted in production."
      );
    }

    const client = new FiberRpcClient(parsed.toString(), 4_000);
    try {
      const info = await client.nodeInfo();
      const nodeId = info.pubkey ?? info.node_id;
      if (!nodeId) {
        throw new ByonValidationError(
          "Connected node did not return a valid Fiber pubkey/node_id."
        );
      }
      return { nodeId, rpcClient: client };
    } catch (err) {
      if (err instanceof ByonValidationError) throw err;
      throw new ByonValidationError(
        `Could not reach BYON Fiber node: ${(err as Error).message}`
      );
    }
  }

  getClusterStatus(): ClusterStatusResponse {
    const allSlots = Array.from(this.slots.values());
    const healthySlots = allSlots.filter((s) => s.healthy);
    const availableSlots = healthySlots.filter(
      (s) => s.assignedParticipantId === null
    );

    return {
      ok: Boolean(this.hostNodeId) && healthySlots.length > 0,
      network: "testnet",
      currency: "Fibt",
      hostNodeId: this.hostNodeId,
      totalSlots: allSlots.length,
      availableSlots: availableSlots.length,
      readyChannels: healthySlots.length,
      ckbUsdRate: this.ckbUsdRate,
      poolBalances: allSlots.map((s) => ({
        slotId: s.slotId,
        healthy: s.healthy,
        available: s.healthy && s.assignedParticipantId === null,
        localBalanceCkb: formatCkb(s.localBalanceShannons),
        remoteBalanceCkb: formatCkb(s.remoteBalanceShannons),
      })),
    };
  }
}
