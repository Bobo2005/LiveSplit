import { Router } from "express";
import { nanoid } from "nanoid";
import { z } from "zod";
import { ckbToShannons } from "@livesplit/shared";
import {
  MIN_CKB_L1_PAYOUT_SHANNONS,
  TreasuryConfigError,
} from "../ckb/TreasuryService.js";
import type { AppContext } from "../context.js";
import { DuplicateDepositError } from "../db/index.js";

const verifyDepositSchema = z.object({
  walletAddress: z.string().trim().min(10).max(150),
  txHash: z
    .string()
    .trim()
    .regex(/^0x[0-9a-fA-F]{64}$/, "Invalid transaction hash format"),
});

const withdrawWalletSchema = z.object({
  walletAddress: z.string().trim().min(10).max(150),
  amountCkb: z.number().min(61, "Minimum withdrawal is 61 CKB").optional(),
});

export function createWalletRouter(ctx: AppContext): Router {
  const router = Router();

  // GET /api/wallet/config — Treasury receiving address + platform fee settings
  router.get("/config", async (_req, res, next) => {
    try {
      const feeBps = ctx.platformFeeBps ?? 500;
      const treasuryAddress = ctx.treasury
        ? await ctx.treasury.getTreasuryAddress()
        : null;

      res.json({
        treasuryAddress,
        platformFeeBps: feeBps,
        platformFeePercent: feeBps / 100,
        minPayoutShannons: MIN_CKB_L1_PAYOUT_SHANNONS,
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /api/wallet/balance/:address — User's LiveSplit balance + deposit/payout history
  router.get("/balance/:address", (req, res, next) => {
    try {
      const address = req.params.address.trim();
      if (!address) {
        res.status(400).json({ error: "Wallet address is required" });
        return;
      }

      const balance = ctx.balances
        ? ctx.balances.getBalance(address)
        : {
            walletAddress: address,
            availableShannons: 0,
            lockedShannons: 0,
            updatedAt: Date.now(),
          };
      const deposits = ctx.deposits ? ctx.deposits.listByWallet(address, 20) : [];
      const payouts = ctx.payouts ? ctx.payouts.listByRecipient(address, 20) : [];

      res.json({ balance, deposits, payouts });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/wallet/deposit/verify — Verify CKB Testnet top-up tx on-chain and credit balance
  router.post("/deposit/verify", async (req, res, next) => {
    try {
      if (!ctx.treasury || !ctx.deposits) {
        res.status(503).json({ error: "Treasury service is not available" });
        return;
      }

      const parsed = verifyDepositSchema.parse(req.body);

      // Fast replay check before RPC call
      const existing = ctx.deposits.findByTxHash(parsed.txHash);
      if (existing) {
        res.status(409).json({
          error: "This top-up transaction has already been credited to your balance.",
        });
        return;
      }

      let verified;
      try {
        verified = await ctx.treasury.verifyDepositTx(parsed.txHash);
      } catch (err) {
        if (err instanceof TreasuryConfigError) {
          res.status(503).json({ error: err.message });
          return;
        }
        res.status(400).json({
          error:
            err instanceof Error
              ? err.message
              : "Could not verify deposit transaction on CKB Testnet.",
        });
        return;
      }

      try {
        const result = ctx.deposits.recordConfirmedDepositAtomic({
          id: nanoid(14),
          walletAddress: parsed.walletAddress,
          txHash: verified.txHash,
          amountShannons: verified.amountShannons,
          provider: "ckb_ccc",
        });

        res.status(201).json(result);
      } catch (err) {
        if (err instanceof DuplicateDepositError) {
          res.status(409).json({
            error: "This top-up transaction has already been credited to your balance.",
          });
          return;
        }
        throw err;
      }
    } catch (err) {
      next(err);
    }
  });

  // POST /api/wallet/withdraw — Withdraw unused user balance back to their connected CKB wallet
  router.post("/withdraw", async (req, res, next) => {
    try {
      if (!ctx.treasury || !ctx.balances || !ctx.payouts) {
        res.status(503).json({ error: "Treasury service is not available" });
        return;
      }

      const parsed = withdrawWalletSchema.parse(req.body);
      const current = ctx.balances.getBalance(parsed.walletAddress);
      const targetShannons =
        parsed.amountCkb !== undefined
          ? Number(ckbToShannons(parsed.amountCkb))
          : current.availableShannons;

      if (targetShannons < MIN_CKB_L1_PAYOUT_SHANNONS) {
        res.status(400).json({
          error:
            "Minimum wallet withdrawal is 61 CKB (required by the CKB network).",
        });
        return;
      }

      const reserved = ctx.balances.reserveWithdrawal(
        parsed.walletAddress,
        targetShannons
      );
      if (!reserved.ok) {
        res.status(409).json({
          error: "Insufficient available balance to withdraw that amount.",
        });
        return;
      }

      const payout = ctx.payouts.createWalletWithdrawalPayout({
        id: nanoid(14),
        recipientAddress: parsed.walletAddress,
        amountShannons: targetShannons,
      });

      try {
        const sent = await ctx.treasury.sendCkbPayout(
          parsed.walletAddress,
          BigInt(targetShannons)
        );
        const updatedPayout = ctx.payouts.markSent(payout.id, sent.txHash);
        const updatedBalance = ctx.balances.finalizeWithdrawal(
          parsed.walletAddress,
          targetShannons
        );

        res.json({
          payout: updatedPayout,
          balance: updatedBalance,
          txHash: sent.txHash,
          explorerUrl: sent.explorerUrl,
        });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to send CKB withdrawal.";
        ctx.payouts.markFailed(payout.id, msg);
        ctx.balances.revertWithdrawal(parsed.walletAddress, targetShannons);

        const status = err instanceof TreasuryConfigError ? 503 : 502;
        res.status(status).json({ error: msg });
      }
    } catch (err) {
      next(err);
    }
  });

  return router;
}
