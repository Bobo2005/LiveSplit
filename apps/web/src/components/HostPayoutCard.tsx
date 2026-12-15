"use client";

import React, { useEffect, useState } from "react";
import {
  formatCkb,
  formatUsd,
  type RoomPayoutSummary,
} from "@livesplit/shared";
import { api, ApiError, CKB_USD_RATE } from "@/lib/api";

interface HostPayoutCardProps {
  roomId: string;
  initialSummary?: RoomPayoutSummary | null;
  hostToken: string | null;
  liveGrossShannons?: number;
}

export function HostPayoutCard({
  roomId,
  initialSummary = null,
  hostToken,
  liveGrossShannons,
}: HostPayoutCardProps) {
  const [summary, setSummary] = useState<RoomPayoutSummary | null>(
    initialSummary
  );
  const [mode, setMode] = useState<"host" | "merchant">("host");
  const [merchantLabel, setMerchantLabel] = useState("");
  const [merchantAddress, setMerchantAddress] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialSummary) {
      setSummary(initialSummary);
      return;
    }
    let active = true;
    void api
      .getRoomPayoutSummary(roomId)
      .then((res) => {
        if (active) setSummary(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [roomId, initialSummary, liveGrossShannons]);

  if (!summary) return null;

  const isPaidOut = summary.alreadyWithdrawn && summary.payout;
  const belowMin =
    summary.grossCollectedShannons > 0 &&
    summary.hostNetPayoutShannons < summary.minWithdrawShannons;

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault();
    if (!hostToken) return;
    if (mode === "merchant" && !merchantAddress.trim()) {
      setError("Please enter the merchant's CKB wallet address.");
      return;
    }
    setWithdrawing(true);
    setError(null);
    try {
      const res = await api.withdrawRoomPayout(
        roomId,
        hostToken,
        mode === "merchant"
          ? {
              merchantAddress: merchantAddress.trim(),
              merchantLabel: merchantLabel.trim() || "Merchant Payout",
            }
          : undefined
      );
      setSummary(res.payoutSummary);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : (err as Error).message || "Could not send payout."
      );
    } finally {
      setWithdrawing(false);
    }
  }

  return (
    <div className="card stack" style={{ gap: 14 }}>
      <div className="bar" style={{ justifyContent: "space-between" }}>
        <div>
          <h3 style={{ margin: 0 }}>Host payout</h3>
          <small className="mut">
            Host {100 - summary.feePercent}% · LiveSplit {summary.feePercent}%
          </small>
        </div>
        {isPaidOut ? (
          <span className="badge ok">Paid out ✓</span>
        ) : summary.canWithdraw ? (
          <span className="badge blue">Ready</span>
        ) : null}
      </div>

      <div className="prev">
        <div>
          <b>{formatCkb(summary.grossCollectedShannons)}</b>
          <small>Collected</small>
        </div>
        <div>
          <b>{formatCkb(summary.platformFeeShannons)}</b>
          <small>Fee ({summary.feePercent}%)</small>
        </div>
        <div>
          <b className="ok">{formatCkb(summary.hostNetPayoutShannons)}</b>
          <small>Payout ({formatUsd(summary.hostNetPayoutShannons, CKB_USD_RATE)})</small>
        </div>
      </div>

      {isPaidOut && summary.payout && (
        <div className="banner" style={{ fontSize: 14 }}>
          Sent to {summary.payout.recipientLabel}
          {summary.payout.explorerUrl && (
            <a
              href={summary.payout.explorerUrl}
              target="_blank"
              rel="noreferrer"
              style={{ textDecoration: "underline", marginLeft: 10 }}
            >
              View on Explorer ↗
            </a>
          )}
        </div>
      )}

      {!isPaidOut && hostToken && summary.grossCollectedShannons > 0 && (
        <form onSubmit={(e) => void handleWithdraw(e)} className="stack" style={{ gap: 12 }}>
          <div className="chips">
            <button
              type="button"
              className={`chip ${mode === "host" ? "on" : ""}`}
              onClick={() => {
                setMode("host");
                setError(null);
              }}
            >
              My wallet
            </button>
            <button
              type="button"
              className={`chip ${mode === "merchant" ? "on" : ""}`}
              onClick={() => {
                setMode("merchant");
                setError(null);
              }}
            >
              Pay a merchant
            </button>
          </div>

          {mode === "merchant" && (
            <div className="stack" style={{ gap: 10 }}>
              <input
                className="f"
                value={merchantLabel}
                onChange={(e) => setMerchantLabel(e.target.value)}
                placeholder="Merchant or order name (e.g., Dinner bill)"
              />
              <input
                className="f"
                required
                value={merchantAddress}
                onChange={(e) => setMerchantAddress(e.target.value)}
                placeholder="Merchant CKB address (ckt1…)"
              />
            </div>
          )}

          {belowMin && (
            <small style={{ color: "var(--warn)" }}>
              Minimum wallet payout is 61 CKB (CKB network minimum).
            </small>
          )}

          {error && <div className="err-banner">{error}</div>}

          <button
            type="submit"
            disabled={withdrawing || !summary.canWithdraw}
            className="pill blue sm"
            style={{ justifySelf: "start" }}
          >
            {withdrawing
              ? "Sending payout…"
              : mode === "merchant"
                ? `Pay merchant (${formatCkb(summary.hostNetPayoutShannons)})`
                : `Withdraw (${formatCkb(summary.hostNetPayoutShannons)})`}
          </button>
        </form>
      )}
    </div>
  );
}
