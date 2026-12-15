"use client";

import React, { useEffect, useState } from "react";
import { ccc } from "@ckb-ccc/connector-react";
import { ckbToShannons, formatCkb, formatUsd } from "@livesplit/shared";
import {
  api,
  ApiError,
  CKB_USD_RATE,
  type WalletConfigResponse,
} from "@/lib/api";
import { useWallet } from "./Providers";

interface WalletBalanceModalProps {
  open: boolean;
  onClose: () => void;
}

const TOP_UP_PRESETS = [65, 100, 250, 500];

export function WalletBalanceModal({ open, onClose }: WalletBalanceModalProps) {
  const {
    ckbAddress,
    signer,
    balanceShannons,
    onChainBalanceShannons,
    refreshBalance,
  } = useWallet();
  const [tab, setTab] = useState<"topup" | "withdraw" | "card">("topup");
  const [config, setConfig] = useState<WalletConfigResponse | null>(null);

  const [topUpCkb, setTopUpCkb] = useState<number>(100);
  const [manualTxHash, setManualTxHash] = useState("");
  const [withdrawCkb, setWithdrawCkb] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [explorerUrl, setExplorerUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSuccessMsg(null);
    setExplorerUrl(null);
    void refreshBalance();
    void api
      .getWalletConfig()
      .then((res) => setConfig(res))
      .catch(() => setConfig(null));
  }, [open, refreshBalance]);

  if (!open || !ckbAddress) return null;

  async function handleTopUpWithWallet() {
    if (!ckbAddress || !signer) {
      setError("Please reconnect your wallet to send a top-up.");
      return;
    }
    if (!config?.treasuryAddress) {
      setError(
        "Treasury receiving address is not set on the server yet (TREASURY_CKB_ADDRESS)."
      );
      return;
    }
    if (topUpCkb < 61) {
      setError("Minimum CKB transfer is 61 CKB (required by the CKB network).");
      return;
    }

    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    setExplorerUrl(null);
    try {
      const dest = await ccc.Address.fromString(
        config.treasuryAddress,
        signer.client
      );
      const tx = ccc.Transaction.from({
        outputs: [{ lock: dest.script, capacity: ckbToShannons(topUpCkb) }],
      });
      await tx.completeInputsByCapacity(signer);
      await tx.completeFeeBy(signer, 1000);
      const txHash = await signer.sendTransaction(tx);

      const verified = await api.verifyWalletDeposit(ckbAddress, txHash);
      await refreshBalance();
      setSuccessMsg(
        `Added ${formatCkb(verified.deposit.amountShannons)} to your balance.`
      );
      setExplorerUrl(`https://pudge.explorer.nervos.org/transaction/${txHash}`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : (err as Error).message || "Top-up failed."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleManualVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!ckbAddress || !manualTxHash.trim()) return;
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const verified = await api.verifyWalletDeposit(
        ckbAddress,
        manualTxHash.trim()
      );
      await refreshBalance();
      setManualTxHash("");
      setSuccessMsg(
        `Added ${formatCkb(verified.deposit.amountShannons)} to your balance.`
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : (err as Error).message || "Could not verify transaction."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault();
    if (!ckbAddress) return;
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    setExplorerUrl(null);
    try {
      const amt = withdrawCkb.trim() ? Number(withdrawCkb) : undefined;
      const res = await api.withdrawWalletBalance(ckbAddress, amt);
      await refreshBalance();
      setWithdrawCkb("");
      setSuccessMsg(
        `Sent ${formatCkb(res.payout.netPayoutShannons)} back to your wallet.`
      );
      setExplorerUrl(res.explorerUrl);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : (err as Error).message || "Withdrawal failed."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-bg"
      role="dialog"
      aria-modal="true"
      aria-label="LiveSplit balance"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal fade stack">
        <div className="bar" style={{ justifyContent: "space-between" }}>
          <div>
            <div className="eyebrow" style={{ marginBottom: 2 }}>
              LiveSplit Balance
            </div>
            <h3 style={{ margin: 0, fontSize: 22 }}>
              {formatCkb(balanceShannons)}
            </h3>
            <small className="mut">
              ≈ {formatUsd(balanceShannons, CKB_USD_RATE)} · 0 fee splits
              {onChainBalanceShannons !== null && (
                <> · Wallet: {formatCkb(onChainBalanceShannons)} (Testnet)</>
              )}
            </small>
          </div>
          <button
            type="button"
            className="pill grey xs"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="chips">
          {(
            [
              ["topup", "Top up"],
              ["withdraw", "Withdraw"],
              ["card", "Card / Bank"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`chip ${tab === id ? "on" : ""}`}
              onClick={() => {
                setTab(id);
                setError(null);
                setSuccessMsg(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {error && <div className="err-banner">{error}</div>}
        {successMsg && (
          <div className="banner">
            {successMsg}{" "}
            {explorerUrl && (
              <a
                href={explorerUrl}
                target="_blank"
                rel="noreferrer"
                style={{ textDecoration: "underline", marginLeft: 8 }}
              >
                View on Explorer ↗
              </a>
            )}
          </div>
        )}

        {tab === "topup" && (
          <div className="stack">
            <label>
              Top-up amount (CKB)
              <input
                className="f"
                type="number"
                min={61}
                value={topUpCkb}
                onChange={(e) => setTopUpCkb(Number(e.target.value))}
              />
            </label>

            <div className="chips">
              {TOP_UP_PRESETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  className={`chip ${topUpCkb === amt ? "on" : ""}`}
                  onClick={() => setTopUpCkb(amt)}
                >
                  {amt} CKB
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={busy}
              className="pill blue"
              onClick={() => void handleTopUpWithWallet()}
            >
              {busy ? "Confirming top-up…" : `Top up ${topUpCkb} CKB with wallet`}
            </button>

            <form
              onSubmit={(e) => void handleManualVerify(e)}
              className="stack"
              style={{
                borderTop: "1px solid var(--line)",
                paddingTop: 14,
                gap: 10,
              }}
            >
              <small className="mut">
                Already sent a transfer? Paste the transaction hash to credit it:
              </small>
              <div className="bar">
                <input
                  className="f"
                  style={{ flex: 1 }}
                  value={manualTxHash}
                  onChange={(e) => setManualTxHash(e.target.value)}
                  placeholder="0x…"
                />
                <button
                  type="submit"
                  className="pill grey sm"
                  disabled={busy || !manualTxHash.trim()}
                >
                  Verify
                </button>
              </div>
            </form>
          </div>
        )}

        {tab === "withdraw" && (
          <form onSubmit={(e) => void handleWithdraw(e)} className="stack">
            <label>
              Amount to withdraw (CKB)
              <input
                className="f"
                type="number"
                min={61}
                value={withdrawCkb}
                onChange={(e) => setWithdrawCkb(e.target.value)}
                placeholder="Leave blank to withdraw full balance"
              />
              <small className="mut">
                Minimum withdrawal is 61 CKB. Unused funds return directly to your wallet.
              </small>
            </label>
            <button
              type="submit"
              className="pill blue"
              disabled={busy || balanceShannons < 6_100_000_000}
            >
              {busy ? "Sending to wallet…" : "Withdraw to my wallet"}
            </button>
          </form>
        )}

        {tab === "card" && (
          <div className="card" style={{ background: "var(--bg2)" }}>
            <h3 style={{ margin: "0 0 8px", fontSize: 17 }}>
              Traditional bank + blockchain wallet (Roadmap)
            </h3>
            <p style={{ fontSize: 14 }}>
              Soon you&apos;ll be able to use your traditional bank account and
              cards (Stripe, Paystack, Open Banking, Apple Pay / Google Pay)
              mutually alongside your blockchain wallet — transfer from your
              bank, pay into live rooms, split bills directly from your bank,
              and settle payouts to either rail seamlessly.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
