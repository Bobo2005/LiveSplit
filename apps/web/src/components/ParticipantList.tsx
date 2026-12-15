"use client";

import React from "react";
import { formatCkb, type Participant } from "@livesplit/shared";

interface ParticipantListProps {
  participants: Participant[];
  currentParticipantId: string | null;
  isHost: boolean;
  nowMs: number;
  onKick?: (participantId: string) => void;
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ParticipantList({
  participants,
  currentParticipantId,
  isHost,
  nowMs,
  onKick,
}: ParticipantListProps) {
  const sorted = [...participants].sort((a, b) => {
    const aActive = a.status !== "left" ? 0 : 1;
    const bActive = b.status !== "left" ? 0 : 1;
    if (aActive !== bActive) return aActive - bActive;
    return a.joinedAt - b.joinedAt;
  });

  const activeCount = participants.filter((p) => p.status !== "left").length;

  return (
    <div className="card">
      <div
        className="bar"
        style={{ justifyContent: "space-between", marginBottom: 8 }}
      >
        <h3 style={{ margin: 0 }}>People ({activeCount} active)</h3>
        <small className="mut">{participants.length} total</small>
      </div>

      {sorted.length === 0 ? (
        <p className="mut" style={{ fontSize: 14, paddingTop: 8 }}>
          No one has joined yet. Share the invite link to start splitting.
        </p>
      ) : (
        <div>
          {sorted.map((p) => {
            const isSelf = p.id === currentParticipantId;
            const duration = formatDuration((p.leftAt ?? nowMs) - p.joinedAt);
            const walletLabel =
              p.walletMode === "ccc_bridge"
                ? "Wallet"
                : p.walletMode === "byon_rpc"
                  ? "Own node"
                  : "Guest";

            return (
              <div
                key={p.id}
                className="ptr"
                style={{
                  opacity: p.status === "left" ? 0.55 : 1,
                  borderBottom: "1px solid var(--line)",
                }}
              >
                <span className="av">
                  {(p.displayName || "?")[0].toUpperCase()}
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="bar" style={{ gap: 6 }}>
                    <b style={{ fontSize: 14 }}>{p.displayName}</b>
                    {isSelf && <span className="badge blue">You</span>}
                    <span className="badge">{walletLabel}</span>
                  </div>
                  <div style={{ fontSize: 12 }} className="mut">
                    {p.status === "paying" && (
                      <span className="ok">● active</span>
                    )}
                    {p.status === "grace_warning" && (
                      <span style={{ color: "var(--warn)" }}>● reconnecting</span>
                    )}
                    {p.status === "left" && <span>left</span>}
                    {" · "}
                    {duration}
                  </div>
                </div>

                <div style={{ textAlign: "right" }}>
                  <b style={{ fontSize: 13, display: "block" }}>
                    {formatCkb(p.totalPaidShannons ?? 0)}
                  </b>
                  {isHost && p.status !== "left" && onKick && (
                    <button
                      type="button"
                      className="pill danger xs"
                      style={{ marginTop: 4 }}
                      onClick={() => onKick(p.id)}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
