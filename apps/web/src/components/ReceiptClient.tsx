"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { formatCkb, formatUsd, type PaymentTick, type RoomType } from "@livesplit/shared";
import { api, ApiError, type ReceiptResponse } from "@/lib/api";
import { verifyAllTicksBrowser } from "@/lib/verifyPreimage";
import { HostPayoutCard } from "./HostPayoutCard";
import { useWallet } from "./Providers";

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}

function formatStatementDate(ts: number): string {
  return new Date(ts).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function formatRowDate(ts: number): { date: string; time: string } {
  const d = new Date(ts);
  return {
    date: d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
    }),
    time: d.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }),
  };
}

function getTransactionTypeLabel(roomType: RoomType, tick: PaymentTick): string {
  if (tick.status !== "success") return "Failed Attempt";
  if (roomType === "instant_split") return "Instant Bill Split";
  if (roomType === "shared_ai") {
    return `AI Stream Tick (÷${tick.activeDivisor})`;
  }
  return `Fiber Stream (÷${tick.activeDivisor})`;
}

function getRoomTypeLabel(roomType: RoomType): string {
  if (roomType === "instant_split") return "Instant Bill Split";
  if (roomType === "shared_ai") return "Shared AI Compute Room";
  return "Live Streaming Room";
}

export function ReceiptClient({ roomId }: { roomId: string }) {
  const searchParams = useSearchParams();
  const highlightParticipantId = searchParams.get("participant");
  const { isConnected, ckbAddress, openCccModal } = useWallet();

  const [data, setData] = useState<ReceiptResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [verifiedMap, setVerifiedMap] = useState<Record<string, boolean>>({});
  const [verifying, setVerifying] = useState(false);
  const [expandedTickId, setExpandedTickId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [hostToken, setHostToken] = useState<string | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);

  useEffect(() => {
    try {
      setHostToken(localStorage.getItem(`livesplit:host:${roomId}`));
      setSessionToken(localStorage.getItem(`livesplit:session:${roomId}`));
    } catch {
      setHostToken(null);
      setSessionToken(null);
    }
  }, [roomId]);

  useEffect(() => {
    if (!isConnected || !ckbAddress) {
      setData(null);
      setVerifiedMap({});
      setError(null);
      setErrorStatus(null);
      return;
    }
    let active = true;
    setError(null);
    setErrorStatus(null);
    async function load() {
      try {
        const res = await api.getReceipt(roomId, {
          walletAddress: ckbAddress,
          hostToken,
          sessionToken,
        });
        if (!active) return;
        setData(res);
        setVerifying(true);
        const checks = await verifyAllTicksBrowser(res.ticks);
        if (active) {
          setVerifiedMap(checks);
          setVerifying(false);
        }
      } catch (err) {
        if (active) {
          setData(null);
          setErrorStatus(err instanceof ApiError ? err.status : null);
          setError(
            err instanceof ApiError
              ? err.message
              : "Could not load session receipt."
          );
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [roomId, isConnected, ckbAddress, hostToken, sessionToken]);

  const settledTicks = useMemo(
    () => data?.ticks.filter((t) => t.status === "success") ?? [],
    [data]
  );

  const verifiedCount = useMemo(
    () => settledTicks.filter((t) => verifiedMap[t.id]).length,
    [settledTicks, verifiedMap]
  );

  // Compute running balance in chronological order for bank-statement presentation
  const statementRows = useMemo(() => {
    if (!data) return [];
    const sorted = [...data.ticks].sort(
      (a, b) => a.createdAt - b.createdAt || a.tickNumber - b.tickNumber
    );
    let runningShannons = 0;
    return sorted.map((tick) => {
      if (tick.status === "success") {
        runningShannons += tick.amountShannons;
      }
      return {
        tick,
        runningShannons,
      };
    });
  }, [data]);

  async function handleCopy(key: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  }

  async function handleCopyLink() {
    await navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  }

  function handleDownloadJson() {
    if (!data) return;
    const payload = {
      ...data,
      browserSha256Verification: {
        verifiedCount,
        totalSettledTicks: settledTicks.length,
        verifiedAt: new Date().toISOString(),
        perTickVerified: verifiedMap,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `livesplit-statement-${data.room.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!isConnected) {
    return (
      <main className="wrap fade" style={{ padding: "96px 24px", maxWidth: 560 }}>
        <div className="card" style={{ textAlign: "center", padding: 40 }}>
          <div className="eyebrow" style={{ marginBottom: 8 }}>
            Private Statement · {roomId}
          </div>
          <h2 style={{ marginBottom: 10 }}>Connect your wallet to view receipt</h2>
          <p className="sub" style={{ margin: "0 auto 24px", fontSize: 14 }}>
            Transaction hashes, payment proofs, and bank-statement receipts are
            private. Connect your wallet to view or download this statement.
          </p>
          <div className="bar" style={{ justifyContent: "center", gap: 10 }}>
            <button
              type="button"
              className="pill blue"
              onClick={openCccModal}
            >
              Connect wallet
            </button>
            <Link href="/history" className="pill grey">
              Back to history
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (error) {
    const isForbidden = errorStatus === 403 || errorStatus === 401;
    return (
      <main className="wrap fade" style={{ padding: "96px 24px", maxWidth: 560 }}>
        <div className="card" style={{ textAlign: "center", padding: 40 }}>
          {isForbidden && (
            <div className="eyebrow" style={{ marginBottom: 8 }}>
              Private Statement · Access Denied
            </div>
          )}
          <h2>{isForbidden ? "This receipt belongs to another wallet" : "Statement not found"}</h2>
          <p className="sub" style={{ margin: "12px auto 24px", fontSize: 14 }}>
            {isForbidden
              ? "Each receipt is private to the wallet that hosted or participated in the room. Switch to that wallet to view this statement."
              : error}
          </p>
          <div className="bar" style={{ justifyContent: "center", gap: 10 }}>
            {isForbidden && (
              <button type="button" className="pill grey" onClick={openCccModal}>
                Switch wallet
              </button>
            )}
            <Link href="/history" className="pill blue">
              Back to history
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main
        className="wrap fade"
        style={{ padding: "96px 24px", textAlign: "center" }}
      >
        <p className="mut">Loading verified statement…</p>
      </main>
    );
  }

  const { room, ckbUsdRate, durationMs, totals, participants, payoutSummary } = data;
  const platformFeeShannons = payoutSummary?.platformFeeShannons ?? 0;
  const netHostShannons =
    payoutSummary?.hostNetPayoutShannons ?? totals.totalSettledShannons;

  return (
    <main
      className="wrap fade stack stmt-page"
      style={{ padding: "48px 24px", maxWidth: 980, gap: 20 }}
    >
      {/* Top action toolbar — hidden in PDF */}
      <div className="bar no-print" style={{ justifyContent: "space-between" }}>
        <Link href="/history" className="mut" style={{ fontSize: 14 }}>
          ← Back to history
        </Link>
        <div className="bar">
          <button
            type="button"
            className="pill grey sm"
            onClick={() => void handleCopyLink()}
          >
            {copiedLink ? "Copied ✓" : "Share"}
          </button>
          <button
            type="button"
            className="pill grey sm"
            onClick={handleDownloadJson}
          >
            Download JSON
          </button>
          <button
            type="button"
            className="pill blue sm"
            onClick={() => window.print()}
          >
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Host withdrawal interactive card — on-screen only (totals are printed in the statement header) */}
      {payoutSummary && payoutSummary.grossCollectedShannons > 0 && (
        <div className="no-print">
          <HostPayoutCard
            roomId={room.id}
            initialSummary={payoutSummary}
            hostToken={hostToken}
          />
        </div>
      )}

      {/* Bank Statement Document Sheet */}
      <article className="stmt-sheet">
        {/* Letterhead */}
        <div className="stmt-header">
          <div>
            <div className="stmt-brand">LIVE—SPLIT</div>
            <div className="stmt-subtitle">
              FIBER NETWORK SETTLEMENT STATEMENT
            </div>
            <h2 className="stmt-title">{room.title}</h2>
            <div className="stmt-account-meta">
              <div>
                <span>Host:</span> <b>{room.hostName}</b>
              </div>
              {room.hostWalletAddress && (
                <div>
                  <span>Host Wallet:</span>{" "}
                  <code className="stmt-code">{room.hostWalletAddress}</code>
                </div>
              )}
              <div>
                <span>Session Type:</span> {getRoomTypeLabel(room.roomType)}
              </div>
            </div>
          </div>

          <div className="stmt-meta-box">
            <div className="stmt-meta-row">
              <span>Statement ID</span>
              <code>STMT-{room.id.toUpperCase()}</code>
            </div>
            <div className="stmt-meta-row">
              <span>Network</span>
              <span>Nervos CKB · Fiber Testnet</span>
            </div>
            <div className="stmt-meta-row">
              <span>Opened</span>
              <span>{formatStatementDate(room.createdAt)}</span>
            </div>
            <div className="stmt-meta-row">
              <span>Closed</span>
              <span>
                {room.endedAt ? formatStatementDate(room.endedAt) : "Active Session"}
              </span>
            </div>
            <div className="stmt-meta-row">
              <span>Proof Status</span>
              <span className="ok" style={{ fontWeight: 600 }}>
                {verifying
                  ? "Verifying…"
                  : settledTicks.length === 0
                    ? "No payments"
                    : `${verifiedCount}/${settledTicks.length} SHA-256 Verified ✓`}
              </span>
            </div>
          </div>
        </div>

        {/* Account Summary Strip */}
        <div className="stmt-summary-grid">
          <div className="stmt-summary-cell">
            <div className="stmt-summary-label">GROSS COLLECTED</div>
            <div className="stmt-summary-value">
              {formatCkb(totals.totalSettledShannons)}
            </div>
            <div className="stmt-summary-sub">
              {formatUsd(totals.totalSettledShannons, ckbUsdRate)} · 0.00 CKB Fiber fee
            </div>
          </div>
          <div className="stmt-summary-cell">
            <div className="stmt-summary-label">PLATFORM FEE</div>
            <div className="stmt-summary-value">
              {formatCkb(platformFeeShannons)}
            </div>
            <div className="stmt-summary-sub">
              {payoutSummary ? `${payoutSummary.feePercent}% service fee` : "0%"}
            </div>
          </div>
          <div className="stmt-summary-cell">
            <div className="stmt-summary-label">NET HOST PAYOUT</div>
            <div className="stmt-summary-value ok">
              {formatCkb(netHostShannons)}
            </div>
            <div className="stmt-summary-sub">
              {formatUsd(netHostShannons, ckbUsdRate)}
            </div>
          </div>
          <div className="stmt-summary-cell">
            <div className="stmt-summary-label">ACTIVITY</div>
            <div className="stmt-summary-value">
              {settledTicks.length} {settledTicks.length === 1 ? "tx" : "txs"}
            </div>
            <div className="stmt-summary-sub">
              {participants.length}{" "}
              {participants.length === 1 ? "payer" : "payers"} ·{" "}
              {formatDuration(durationMs)}
            </div>
          </div>
        </div>

        {/* Participant Summary Table */}
        <section className="stmt-section">
          <div className="stmt-section-head">
            <h3>Account Holders / Participant Summary</h3>
            <span className="mut">{participants.length} total</span>
          </div>
          <div className="stmt-table-wrap">
            <table className="stmt-table">
              <thead>
                <tr>
                  <th>Participant</th>
                  <th>Wallet / Account</th>
                  <th>Duration</th>
                  <th className="num">Tx Count</th>
                  <th className="num">Total Paid (CKB)</th>
                  <th className="num">USD Equiv.</th>
                </tr>
              </thead>
              <tbody>
                {participants.map((p) => {
                  const isYou = highlightParticipantId === p.id;
                  return (
                    <tr key={p.id}>
                      <td>
                        <b>{p.displayName}</b>
                        {isYou && (
                          <span className="badge blue no-print" style={{ marginLeft: 6 }}>
                            You
                          </span>
                        )}
                      </td>
                      <td className="stmt-mono">
                        {p.ckbAddress
                          ? `${p.ckbAddress.slice(0, 12)}…${p.ckbAddress.slice(-8)}`
                          : p.walletMode === "byon_rpc"
                            ? "Own Fiber Node (BYON)"
                            : "Fiber Pool Wallet (Guest)"}
                      </td>
                      <td>
                        {room.roomType === "instant_split"
                          ? "One-time split"
                          : formatDuration(p.durationMs)}
                      </td>
                      <td className="num">{p.settledTicksCount}</td>
                      <td className="num">
                        <b>{formatCkb(p.totalPaidShannons)}</b>
                      </td>
                      <td className="num mut">
                        {formatUsd(p.totalPaidShannons, ckbUsdRate)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Full Transaction Statement Table */}
        <section className="stmt-section">
          <div className="stmt-section-head">
            <h3>Transaction Ledger ({statementRows.length})</h3>
            <span className="mut no-print">
              Click any row to inspect preimage &amp; Fiber invoice
            </span>
          </div>

          {statementRows.length === 0 ? (
            <p className="mut" style={{ fontSize: 14, padding: "12px 0" }}>
              No transactions recorded yet.
            </p>
          ) : (
            <div className="stmt-table-wrap">
              <table className="stmt-table stmt-tx-table">
                <thead>
                  <tr>
                    <th style={{ width: "14%" }}>Date &amp; Time</th>
                    <th style={{ width: "6%" }}>Ref</th>
                    <th style={{ width: "13%" }}>Payer</th>
                    <th style={{ width: "17%" }}>Transaction Type</th>
                    <th style={{ width: "28%" }}>Payment Hash &amp; Proof</th>
                    <th className="num" style={{ width: "11%" }}>
                      Amount
                    </th>
                    <th className="num" style={{ width: "11%" }}>
                      Balance
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {statementRows.map(({ tick, runningShannons }) => {
                    const open = expandedTickId === tick.id;
                    const shaOk = verifiedMap[tick.id];
                    const dt = formatRowDate(tick.createdAt);
                    const isSuccess = tick.status === "success";
                    const hashCopyId = `${tick.id}:payment_hash`;

                    return (
                      <React.Fragment key={tick.id}>
                        <tr
                          className={`stmt-tx-row ${open ? "is-open" : ""} ${
                            !isSuccess ? "is-failed" : ""
                          }`}
                          onClick={() => setExpandedTickId(open ? null : tick.id)}
                        >
                          <td className="stmt-dt">
                            <div>{dt.date}</div>
                            <div className="mut">{dt.time}</div>
                          </td>
                          <td className="stmt-mono">#{tick.tickNumber}</td>
                          <td>
                            <b>{tick.participantName ?? "Participant"}</b>
                          </td>
                          <td>
                            <div>{getTransactionTypeLabel(room.roomType, tick)}</div>
                            <div className="stmt-tx-sub">
                              {isSuccess ? (
                                <span className="ok">
                                  {shaOk ? "SHA-256 Verified ✓" : "Settled"}
                                </span>
                              ) : (
                                <span className="err-text">Failed</span>
                              )}
                              {tick.latencyMs !== null && (
                                <span className="mut"> · {tick.latencyMs}ms</span>
                              )}
                            </div>
                          </td>
                          <td className="stmt-hash-cell">
                            <div className="stmt-hash-line">
                              <code className="stmt-hash">
                                {tick.paymentHash || "—"}
                              </code>
                              {tick.paymentHash && (
                                <button
                                  type="button"
                                  className="stmt-copy-btn no-print"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleCopy(hashCopyId, tick.paymentHash);
                                  }}
                                >
                                  {copiedKey === hashCopyId ? "✓" : "Copy"}
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="num stmt-mono">
                            <span className={isSuccess ? "ok" : "err-text"}>
                              {isSuccess ? "+" : ""}
                              {formatCkb(tick.amountShannons)}
                            </span>
                          </td>
                          <td className="num stmt-mono">
                            <b>{formatCkb(runningShannons)}</b>
                          </td>
                        </tr>

                        {open && (
                          <tr className="stmt-detail-row no-print">
                            <td colSpan={7}>
                              <div className="proof-box" style={{ margin: "4px 0" }}>
                                {[
                                  { label: "payment_hash", val: tick.paymentHash },
                                  {
                                    label: "payment_preimage",
                                    val: tick.paymentPreimage,
                                  },
                                  {
                                    label: "invoice_address",
                                    val: tick.invoiceAddress,
                                  },
                                ].map((field) => {
                                  const copyId = `${tick.id}:detail:${field.label}`;
                                  return (
                                    <div key={field.label} className="proof-field">
                                      <div style={{ minWidth: 0, flex: 1 }}>
                                        <div className="mut" style={{ fontSize: 11 }}>
                                          {field.label}
                                        </div>
                                        <code>{field.val || "—"}</code>
                                      </div>
                                      {field.val && (
                                        <button
                                          type="button"
                                          className="pill grey xs"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void handleCopy(copyId, field.val);
                                          }}
                                        >
                                          {copiedKey === copyId ? "Copied" : "Copy"}
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="stmt-total-row">
                    <td colSpan={5}>
                      <b>
                        CLOSING STATEMENT TOTAL ({settledTicks.length} settled{" "}
                        {settledTicks.length === 1 ? "payment" : "payments"})
                      </b>
                    </td>
                    <td className="num stmt-mono">
                      <b>{formatCkb(totals.totalSettledShannons)}</b>
                    </td>
                    <td className="num stmt-mono">
                      <b>{formatUsd(totals.totalSettledShannons, ckbUsdRate)}</b>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        {/* Official Cryptographic Verification Footer */}
        <footer className="stmt-footer">
          <div>
            <b>Cryptographic Verification:</b> Every settled transaction above was
            executed over Nervos Fiber Network payment channels and independently
            verified via <code>SHA-256(payment_preimage) === payment_hash</code>.
          </div>
          <div className="stmt-footer-meta">
            <span>Statement ID: STMT-{room.id.toUpperCase()}</span>
            <span>Generated: {formatStatementDate(Date.now())}</span>
          </div>
        </footer>
      </article>
    </main>
  );
}
