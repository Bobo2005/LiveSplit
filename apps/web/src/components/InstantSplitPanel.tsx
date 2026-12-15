"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  calculateInstantSplit,
  formatCkb,
  formatUsd,
  type PaymentTick,
  type Room,
  type RoomTotals,
} from "@livesplit/shared";
import { api, ApiError, CKB_USD_RATE } from "@/lib/api";

interface InstantSplitPanelProps {
  room: Room;
  totals: RoomTotals;
  ticks: PaymentTick[];
  isHost: boolean;
  participantId: string | null;
  sessionToken: string | null;
  onCopyInvite: () => void;
  copiedLink: boolean;
}

export function InstantSplitPanel({
  room,
  totals,
  ticks,
  isHost,
  participantId,
  sessionToken,
  onCopyInvite,
  copiedLink,
}: InstantSplitPanelProps) {
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [myReceiptTick, setMyReceiptTick] = useState<PaymentTick | null>(null);

  const calc = useMemo(() => {
    if (!room.totalBillShannons || !room.targetPayers) return null;
    return calculateInstantSplit({
      totalBillShannons: room.totalBillShannons,
      targetPayers: room.targetPayers,
      includeHostInSplit: room.includeHostInSplit,
    });
  }, [room.totalBillShannons, room.targetPayers, room.includeHostInSplit]);

  const settledTicks = useMemo(
    () => ticks.filter((t) => t.status === "success"),
    [ticks]
  );

  const alreadyPaidTick = useMemo(() => {
    if (myReceiptTick) return myReceiptTick;
    if (!participantId) return null;
    return settledTicks.find((t) => t.participantId === participantId) ?? null;
  }, [myReceiptTick, participantId, settledTicks]);

  if (!calc) return null;

  const expectedPayers = calc.expectedParticipantPayers;
  const paidCount = Math.max(totals.settledTicksCount, settledTicks.length);
  const pct = Math.min(100, Math.round((paidCount / expectedPayers) * 100));
  const completed = paidCount >= expectedPayers || room.status === "ended";
  const expectedTotal = Number(calc.perPersonShareShannons) * expectedPayers;

  async function handlePayMyShare() {
    if (!sessionToken) return;
    setPayError(null);
    setPaying(true);
    try {
      const res = await api.payInstant(room.id, sessionToken);
      setMyReceiptTick(res.tick);
    } catch (err) {
      setPayError(
        err instanceof ApiError ? err.message : (err as Error).message
      );
    } finally {
      setPaying(false);
    }
  }

  return (
    <div className="stack">
      {completed && (
        <div
          className="banner bar"
          style={{ justifyContent: "space-between" }}
        >
          <span>
            Bill 100% paid ✓ All {expectedPayers} shares settled with 0 fees.
          </span>
          <Link href={`/receipt/${room.id}`} className="pill blue sm">
            View receipt
          </Link>
        </div>
      )}

      <div className="card stack">
        <div className="bar" style={{ justifyContent: "space-between" }}>
          <div>
            <div className="eyebrow" style={{ marginBottom: 4 }}>
              Instant bill split · 0 fee
            </div>
            <h3 style={{ margin: 0 }}>
              {formatCkb(calc.totalBillShannons)} total
            </h3>
            <small className="mut">
              ≈ {formatUsd(calc.totalBillShannons, CKB_USD_RATE)} · Split{" "}
              {calc.targetPayers} ways
            </small>
          </div>
          <div style={{ textAlign: "right" }}>
            <small className="mut">Each person pays</small>
            <b style={{ display: "block", fontSize: 24, color: "var(--blue2)" }}>
              {formatCkb(calc.perPersonShareShannons)}
            </b>
            <small className="mut">
              {paidCount} / {expectedPayers} paid
            </small>
          </div>
        </div>

        <div>
          <div
            className="bar"
            style={{ justifyContent: "space-between", fontSize: 13 }}
          >
            <span className="mut">
              {formatCkb(totals.totalSettledShannons)} /{" "}
              {formatCkb(expectedTotal)} paid to host
            </span>
            <b className="ok">{pct}%</b>
          </div>
          <div className="prog-track">
            <div className="prog-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>

        {!isHost && sessionToken && (
          <div style={{ borderTop: "1px solid var(--line)", paddingTop: 16 }}>
            {alreadyPaidTick ? (
              <div
                className="banner bar"
                style={{ justifyContent: "space-between" }}
              >
                <span>
                  Paid {formatCkb(alreadyPaidTick.amountShannons)} ✓
                  {alreadyPaidTick.latencyMs !== null
                    ? ` (${alreadyPaidTick.latencyMs}ms)`
                    : ""}
                </span>
                <Link
                  href={`/receipt/${room.id}?participant=${participantId ?? ""}`}
                  className="pill grey sm"
                >
                  My receipt
                </Link>
              </div>
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                {payError && <div className="err-banner">{payError}</div>}
                <button
                  type="button"
                  className="pill blue"
                  disabled={paying || completed}
                  onClick={() => void handlePayMyShare()}
                  style={{ justifySelf: "start" }}
                >
                  {paying
                    ? `Sending ${formatCkb(calc.perPersonShareShannons)}…`
                    : `Pay my share now (${formatCkb(calc.perPersonShareShannons)} · 0 fee)`}
                </button>
              </div>
            )}
          </div>
        )}

        {isHost && (
          <div
            className="bar"
            style={{
              borderTop: "1px solid var(--line)",
              paddingTop: 16,
              justifyContent: "space-between",
            }}
          >
            <small className="mut">
              Share this room link — each friend pays their share in one tap.
            </small>
            <div className="bar">
              <button
                type="button"
                className="pill grey sm"
                onClick={onCopyInvite}
              >
                {copiedLink ? "Copied ✓" : "Copy share link"}
              </button>
              <Link href={`/receipt/${room.id}`} className="pill grey sm">
                Receipt
              </Link>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div
          className="bar"
          style={{ justifyContent: "space-between", marginBottom: 8 }}
        >
          <h3 style={{ margin: 0 }}>Paid shares ({settledTicks.length})</h3>
          <small className="mut">Verified instant payments</small>
        </div>

        {settledTicks.length === 0 ? (
          <p className="mut" style={{ fontSize: 14 }}>
            No payments yet. As soon as someone pays, it appears here instantly.
          </p>
        ) : (
          <div>
            {settledTicks.map((t) => (
              <div
                key={t.id}
                className="ptr"
                style={{ borderBottom: "1px solid var(--line)" }}
              >
                <span className="av">
                  {(t.participantName ?? "P")[0].toUpperCase()}
                </span>
                <div>
                  <b>{t.participantName ?? "Participant"}</b>
                  <div className="mut" style={{ fontSize: 12 }}>
                    {t.latencyMs !== null ? `Paid in ${t.latencyMs}ms` : "Paid"}
                  </div>
                </div>
                <b className="ok" style={{ marginLeft: "auto" }}>
                  {formatCkb(t.amountShannons)} ✓
                </b>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
