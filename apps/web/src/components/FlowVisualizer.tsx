"use client";

import React from "react";
import { formatCkb, type Participant, type PaymentTick } from "@livesplit/shared";

interface FlowVisualizerProps {
  hostName: string;
  participants: Participant[];
  lastSettledTick: PaymentTick | null;
  totalSettledShannons: number;
}

export function FlowVisualizer({
  hostName,
  participants,
  totalSettledShannons,
}: FlowVisualizerProps) {
  const active = participants.filter(
    (p) => p.status === "paying" || p.status === "grace_warning"
  );

  return (
    <div className="card">
      <div
        className="bar"
        style={{ justifyContent: "space-between", marginBottom: 16 }}
      >
        <div>
          <h3 style={{ margin: 0 }}>Payment flow</h3>
          <small className="mut">
            {active.length > 0
              ? `${active.length} active payer${active.length === 1 ? "" : "s"} → ${hostName} (host)`
              : "Waiting for the first participant to join…"}
          </small>
        </div>
        <b>{formatCkb(totalSettledShannons)}</b>
      </div>

      <div className={`bars ${active.length === 0 ? "idle" : ""}`} aria-hidden>
        {Array.from({ length: 64 }, (_, i) => (
          <i
            key={i}
            style={{
              height: `${(40 + 55 * Math.abs(Math.sin(i / 6))).toFixed(2)}%`,
              animationDelay: `${((i % 16) * -0.12).toFixed(2)}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
