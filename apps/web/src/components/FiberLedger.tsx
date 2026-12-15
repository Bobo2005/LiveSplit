"use client";

import React, { useState } from "react";
import { formatCkb, formatUsd, type PaymentTick } from "@livesplit/shared";
import { CKB_USD_RATE } from "@/lib/api";

interface FiberLedgerProps {
  ticks: PaymentTick[];
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function FiberLedger({ ticks }: FiberLedgerProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const ordered = [...ticks].reverse();

  async function handleCopy(key: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  }

  return (
    <div className="card led">
      <div
        className="bar"
        style={{ justifyContent: "space-between", marginBottom: 12 }}
      >
        <h3 style={{ margin: 0 }}>Ledger ({ticks.length})</h3>
        <small className="mut">Click any row to view proof</small>
      </div>

      {ordered.length === 0 ? (
        <p className="mut" style={{ fontSize: 14 }}>
          No payments yet. Every 5-second payment or instant share appears here live.
        </p>
      ) : (
        <div style={{ maxHeight: 360, overflowY: "auto" }}>
          {ordered.map((t) => {
            const open = expandedId === t.id;
            const ok = t.status === "success";
            return (
              <div key={t.id} className="led-row">
                <button
                  type="button"
                  className="led-btn"
                  onClick={() => setExpandedId(open ? null : t.id)}
                >
                  <span className="bar" style={{ gap: 8 }}>
                    <span className={ok ? "ok" : "err-text"}>
                      {ok ? "●" : "✕"}
                    </span>
                    <b>{t.participantName ?? "Participant"}</b>
                    <span className="mut">
                      {formatCkb(t.amountShannons)} ({formatUsd(t.amountShannons, CKB_USD_RATE)})
                    </span>
                  </span>
                  <span className="bar" style={{ gap: 10 }}>
                    <code>
                      {t.paymentHash ? `${t.paymentHash.slice(0, 12)}…` : formatTime(t.createdAt)}
                    </code>
                    {t.latencyMs !== null && <code>{t.latencyMs}ms</code>}
                    <span className={`badge ${ok ? "ok" : "err"}`}>
                      {ok ? "Paid" : "Failed"}
                    </span>
                  </span>
                </button>

                {open && (
                  <div className="proof-box">
                    {[
                      { label: "payment_hash", val: t.paymentHash },
                      { label: "payment_preimage", val: t.paymentPreimage },
                      { label: "invoice_address", val: t.invoiceAddress },
                    ].map((field) => {
                      const copyId = `${t.id}:${field.label}`;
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
                              onClick={() => void handleCopy(copyId, field.val)}
                            >
                              {copiedKey === copyId ? "Copied" : "Copy"}
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {t.errorMessage && (
                      <div className="err-text">Error: {t.errorMessage}</div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
