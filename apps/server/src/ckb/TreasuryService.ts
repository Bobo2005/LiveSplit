import { ccc } from "@ckb-ccc/core";
import { buildExplorerTxUrl } from "../db/repositories/PayoutRepository.js";

/** Minimum CKB cell capacity on CKB L1 (61 CKB = 6,100,000,000 Shannons). */
export const MIN_CKB_L1_PAYOUT_SHANNONS = 6_100_000_000;

export interface VerifiedDepositTx {
  txHash: string;
  amountShannons: number;
  status: string;
}

export interface SentCkbPayout {
  txHash: string;
  explorerUrl: string;
}

export interface TreasuryProvider {
  getTreasuryAddress(): Promise<string | null>;
  verifyDepositTx(txHash: string): Promise<VerifiedDepositTx>;
  sendCkbPayout(toAddress: string, amountShannons: bigint): Promise<SentCkbPayout>;
}

export class TreasuryConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TreasuryConfigError";
  }
}

export class CkbTreasuryService implements TreasuryProvider {
  private readonly client: ccc.ClientPublicTestnet;
  private readonly privateKey: string | null;
  private cachedAddress: string | null;

  constructor(options?: {
    treasuryAddress?: string;
    treasuryPrivateKey?: string;
  }) {
    this.client = new ccc.ClientPublicTestnet();
    const rawKey = (
      options?.treasuryPrivateKey ??
      process.env.TREASURY_PRIVATE_KEY ??
      ""
    ).trim();
    this.privateKey = rawKey ? (rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`) : null;

    const rawAddr = (
      options?.treasuryAddress ??
      process.env.TREASURY_CKB_ADDRESS ??
      ""
    ).trim();
    this.cachedAddress = rawAddr || null;
  }

  private getSigner(): ccc.SignerCkbPrivateKey {
    if (!this.privateKey) {
      throw new TreasuryConfigError(
        "Treasury private key is not configured on the server yet. Set TREASURY_PRIVATE_KEY in .env to enable live CKB payouts."
      );
    }
    return new ccc.SignerCkbPrivateKey(this.client, this.privateKey);
  }

  async getTreasuryAddress(): Promise<string | null> {
    if (this.cachedAddress) return this.cachedAddress;
    if (!this.privateKey) return null;
    try {
      const signer = this.getSigner();
      this.cachedAddress = await signer.getRecommendedAddress();
      return this.cachedAddress;
    } catch {
      return null;
    }
  }

  /**
   * Verifies a CKB Testnet L1 transaction hash on-chain and sums the exact
   * Shannon capacity sent to `TREASURY_CKB_ADDRESS`.
   */
  async verifyDepositTx(txHash: string): Promise<VerifiedDepositTx> {
    const cleanHash = txHash.trim();
    if (!/^0x[0-9a-fA-F]{64}$/.test(cleanHash)) {
      throw new Error("Invalid CKB transaction hash format.");
    }

    const treasuryAddr = await this.getTreasuryAddress();
    if (!treasuryAddr) {
      throw new TreasuryConfigError(
        "Treasury receiving address is not configured. Set TREASURY_CKB_ADDRESS in .env."
      );
    }

    const expectedAddr = await ccc.Address.fromString(treasuryAddr, this.client);
    const txWithStatus = await this.client.getTransaction(cleanHash);
    if (!txWithStatus || !txWithStatus.transaction) {
      throw new Error(
        "Transaction not found on CKB Testnet yet. Please wait a few seconds and try again."
      );
    }

    const status = txWithStatus.status;
    if (status === "rejected") {
      throw new Error("This transaction was rejected on CKB Testnet.");
    }

    let totalPaidToTreasury = 0n;
    for (const output of txWithStatus.transaction.outputs) {
      if (output.lock.eq(expectedAddr.script)) {
        totalPaidToTreasury += output.capacity;
      }
    }

    if (totalPaidToTreasury <= 0n) {
      throw new Error(
        "This transaction did not send any CKB to the LiveSplit treasury address."
      );
    }

    return {
      txHash: cleanHash,
      amountShannons: Number(totalPaidToTreasury),
      status,
    };
  }

  /**
   * Sends a real CKB Testnet L1 transfer from the LiveSplit treasury to
   * `toAddress` (Host Wallet or Merchant Address) and returns the live txHash.
   */
  async sendCkbPayout(
    toAddress: string,
    amountShannons: bigint
  ): Promise<SentCkbPayout> {
    if (amountShannons < BigInt(MIN_CKB_L1_PAYOUT_SHANNONS)) {
      throw new Error(
        "Minimum CKB wallet payout is 61 CKB (required by the CKB network)."
      );
    }

    const signer = this.getSigner();
    const dest = await ccc.Address.fromString(toAddress.trim(), this.client);

    const tx = ccc.Transaction.from({
      outputs: [
        {
          lock: dest.script,
          capacity: amountShannons,
        },
      ],
    });

    await tx.completeInputsByCapacity(signer);
    await tx.completeFeeBy(signer, 1000);
    const txHash = await signer.sendTransaction(tx);

    return {
      txHash,
      explorerUrl: buildExplorerTxUrl(txHash)!,
    };
  }
}
