import crypto from "node:crypto";
import { shannonsToHex } from "@livesplit/shared";

export interface FiberNodeInfo {
  version?: string;
  pubkey?: string;
  node_id?: string;
  node_name?: string;
  addresses?: string[];
  channel_count?: string | number;
  peers_count?: string | number;
  default_funding_lock_script?: {
    code_hash: string;
    hash_type: string;
    args: string;
  };
}

export interface FiberChannel {
  channel_id: string;
  pubkey?: string;
  peer_id?: string;
  state?: { state_name?: string } | string;
  local_balance?: string;
  remote_balance?: string;
  enabled?: boolean;
}

export interface NewInvoiceInput {
  amountShannons: bigint | number;
  description: string;
  expirySeconds?: number;
}

export interface NewInvoiceResult {
  invoiceAddress: string;
  paymentHash: string;
  paymentPreimage: string;
  amountShannons: bigint;
}

export type FiberPaymentStatus = "Created" | "Inflight" | "Success" | "Failed";

export interface SendPaymentResult {
  paymentHash: string;
  status: FiberPaymentStatus;
  fee: string;
  failedError?: string | null;
}

export interface ConfirmPaymentResult {
  status: "Success" | "Failed";
  paymentHash: string;
  fee: string;
  latencyMs: number;
  error?: string;
}

interface JsonRpcResponse<T> {
  id: number;
  jsonrpc: string;
  result?: T;
  error?: { code: number; message: string; data?: unknown };
}

interface RawNewInvoiceResponse {
  invoice_address: string;
  invoice: {
    data: {
      payment_hash: string;
    };
  };
}

interface RawPaymentResponse {
  payment_hash: string;
  status: FiberPaymentStatus;
  fee?: string;
  failed_error?: string | null;
}

export class FiberRpcError extends Error {
  constructor(
    message: string,
    public readonly method: string,
    public readonly rpcUrl: string,
    public readonly rpcCode?: number
  ) {
    super(message);
    this.name = "FiberRpcError";
  }
}

export function getChannelStateName(channel: FiberChannel): string {
  if (!channel.state) return "UNKNOWN";
  return typeof channel.state === "string"
    ? channel.state
    : channel.state.state_name ?? "UNKNOWN";
}

export function isChannelReady(channel: FiberChannel): boolean {
  const normalized = getChannelStateName(channel).toUpperCase().replace(/_/g, "");
  return normalized === "CHANNELREADY";
}

/**
 * Cryptographically verifies that SHA-256(preimage) === paymentHash.
 */
export function verifyPreimage(
  preimageHex: string,
  paymentHashHex: string
): boolean {
  const cleanPreimage = preimageHex.trim().replace(/^0x/i, "");
  const cleanHash = paymentHashHex.trim().replace(/^0x/i, "").toLowerCase();
  if (!/^[0-9a-f]{64}$/i.test(cleanPreimage) || !/^[0-9a-f]{64}$/i.test(cleanHash)) {
    return false;
  }
  const computed = crypto
    .createHash("sha256")
    .update(Buffer.from(cleanPreimage, "hex"))
    .digest("hex")
    .toLowerCase();
  return computed === cleanHash;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class FiberRpcClient {
  private seq = 1;

  constructor(
    public readonly rpcUrl: string,
    private readonly defaultTimeoutMs = 5_000
  ) {}

  private async call<T>(
    method: string,
    params: unknown[] = [],
    timeoutMs = this.defaultTimeoutMs
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(this.rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          id: this.seq++,
          jsonrpc: "2.0",
          method,
          params,
        }),
      });

      if (!response.ok) {
        throw new FiberRpcError(
          `HTTP ${response.status} calling ${method}`,
          method,
          this.rpcUrl,
          response.status
        );
      }

      const payload = (await response.json()) as JsonRpcResponse<T>;
      if (payload.error) {
        throw new FiberRpcError(
          `Fiber RPC ${method} error (${payload.error.code}): ${payload.error.message}`,
          method,
          this.rpcUrl,
          payload.error.code
        );
      }

      return payload.result as T;
    } catch (err) {
      if (err instanceof FiberRpcError) throw err;
      const isAbort = err instanceof Error && err.name === "AbortError";
      throw new FiberRpcError(
        isAbort
          ? `Fiber RPC ${method} timed out after ${timeoutMs}ms`
          : `Fiber RPC ${method} network error: ${(err as Error).message}`,
        method,
        this.rpcUrl
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async nodeInfo(): Promise<FiberNodeInfo> {
    return this.call<FiberNodeInfo>("node_info", []);
  }

  async listChannels(includeClosed = false): Promise<FiberChannel[]> {
    const res = await this.call<{ channels?: FiberChannel[] }>("list_channels", [
      { include_closed: includeClosed },
    ]);
    return res?.channels ?? [];
  }

  async newInvoice(input: NewInvoiceInput): Promise<NewInvoiceResult> {
    const amountBig =
      typeof input.amountShannons === "bigint"
        ? input.amountShannons
        : BigInt(Math.round(input.amountShannons));
    const expirySeconds = input.expirySeconds ?? 60;
    const paymentPreimage = `0x${crypto.randomBytes(32).toString("hex")}`;

    const raw = await this.call<RawNewInvoiceResponse>("new_invoice", [
      {
        amount: shannonsToHex(amountBig),
        currency: "Fibt",
        description: input.description,
        expiry: `0x${expirySeconds.toString(16)}`,
        final_cltv: "0x28",
        payment_preimage: paymentPreimage,
        hash_algorithm: "sha256",
      },
    ]);

    const invoiceAddress = raw?.invoice_address;
    const paymentHash = raw?.invoice?.data?.payment_hash;

    if (!invoiceAddress || !paymentHash) {
      throw new FiberRpcError(
        `new_invoice returned incomplete payload: ${JSON.stringify(raw)}`,
        "new_invoice",
        this.rpcUrl
      );
    }

    return {
      invoiceAddress,
      paymentHash,
      paymentPreimage,
      amountShannons: amountBig,
    };
  }

  async sendPayment(invoiceAddress: string): Promise<SendPaymentResult> {
    const raw = await this.call<RawPaymentResponse>("send_payment", [
      { invoice: invoiceAddress },
    ]);
    return {
      paymentHash: raw.payment_hash,
      status: raw.status,
      fee: raw.fee ?? "0x0",
      failedError: raw.failed_error ?? null,
    };
  }

  async getPayment(paymentHash: string): Promise<SendPaymentResult> {
    const raw = await this.call<RawPaymentResponse>("get_payment", [
      { payment_hash: paymentHash },
    ]);
    return {
      paymentHash: raw.payment_hash,
      status: raw.status,
      fee: raw.fee ?? "0x0",
      failedError: raw.failed_error ?? null,
    };
  }

  async sendPaymentAndConfirm(
    invoiceAddress: string,
    timeoutMs = 4_000
  ): Promise<ConfirmPaymentResult> {
    const startedAt = Date.now();
    const initial = await this.sendPayment(invoiceAddress);

    if (initial.status === "Success") {
      return {
        status: "Success",
        paymentHash: initial.paymentHash,
        fee: initial.fee,
        latencyMs: Date.now() - startedAt,
      };
    }

    if (initial.status === "Failed") {
      return {
        status: "Failed",
        paymentHash: initial.paymentHash,
        fee: initial.fee,
        latencyMs: Date.now() - startedAt,
        error: initial.failedError ?? "Payment failed immediately",
      };
    }

    const deadline = startedAt + timeoutMs;
    while (Date.now() < deadline) {
      await sleep(200);
      const current = await this.getPayment(initial.paymentHash);

      if (current.status === "Success") {
        return {
          status: "Success",
          paymentHash: current.paymentHash,
          fee: current.fee,
          latencyMs: Date.now() - startedAt,
        };
      }

      if (current.status === "Failed") {
        return {
          status: "Failed",
          paymentHash: current.paymentHash,
          fee: current.fee,
          latencyMs: Date.now() - startedAt,
          error: current.failedError ?? "Payment failed during routing",
        };
      }
    }

    return {
      status: "Failed",
      paymentHash: initial.paymentHash,
      fee: initial.fee,
      latencyMs: Date.now() - startedAt,
      error: `Payment confirmation timed out after ${timeoutMs}ms`,
    };
  }
}
