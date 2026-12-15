"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  calculateInstantSplit,
  calculateLiveSplit,
  ckbToShannons,
  formatCkb,
  formatUsd,
  type RoomType,
} from "@livesplit/shared";
import { api, ApiError, CKB_USD_RATE } from "@/lib/api";
import { useWallet } from "./Providers";

const MODES: Array<{
  id: RoomType;
  glyph: string;
  title: string;
  badge?: string;
  desc: string;
  detail: string;
}> = [
  {
    id: "shared_ai",
    glyph: "AI",
    title: "Shared AI room",
    badge: "Recommended",
    desc: "One Gemini chat, cost split across everyone inside.",
    detail: "Billed every 5 seconds while people are in the room. Leave anytime and AI chat locks.",
  },
  {
    id: "universal",
    glyph: "LV",
    title: "Live shared session",
    desc: "Tutoring, coworking, gated links and notes.",
    detail: "Billed every 5 seconds while people are in the room. Private link & notes unlock only while paying.",
  },
  {
    id: "instant_split",
    glyph: "÷",
    title: "Instant bill split",
    desc: "Fixed total, equal shares, one tap each.",
    detail: "Total bill ÷ people. Zero network fees, live progress to 100%.",
  },
];

const TITLE_PRESETS: Record<
  RoomType,
  Array<{ label: string; title: string; bill?: number; payers?: number }>
> = {
  shared_ai: [
    { label: "Study group", title: "Study group + Gemini AI" },
    { label: "Dev sprint", title: "Gemini shared dev room" },
    { label: "Research room", title: "Group research sprint" },
  ],
  universal: [
    { label: "Live tutoring", title: "Live group tutoring" },
    { label: "Coworking", title: "Shared pro tool session" },
    { label: "Gaming lobby", title: "Private gaming lobby" },
  ],
  instant_split: [
    { label: "Friday dinner", title: "Friday dinner", bill: 300, payers: 3 },
    { label: "Concert tickets", title: "Concert tickets", bill: 600, payers: 4 },
    { label: "Shared plan", title: "Shared subscription plan", bill: 200, payers: 2 },
  ],
};

export function CreateRoomClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isConnected, ckbAddress, walletName, openCccModal } = useWallet();

  const initialModeParam = searchParams.get("mode");
  const initialMode: RoomType =
    initialModeParam === "universal" || initialModeParam === "instant_split"
      ? initialModeParam
      : "shared_ai";

  const [roomType, setRoomType] = useState<RoomType>(initialMode);
  const [title, setTitle] = useState("");
  const [hostName, setHostName] = useState("");
  const [ratePerMinCkb, setRatePerMinCkb] = useState<number>(60);
  const [totalBillCkb, setTotalBillCkb] = useState<number>(300);
  const [targetPayers, setTargetPayers] = useState<number>(3);
  const [includeHostInSplit, setIncludeHostInSplit] = useState<boolean>(true);
  const [maxParticipants, setMaxParticipants] = useState<number>(5);
  const [password, setPassword] = useState("");
  const [resourceUrl, setResourceUrl] = useState("");
  const [resourceNotes, setResourceNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ckbAddress && !hostName) {
      setHostName(walletName ? `${walletName} Host` : `${ckbAddress.slice(0, 8)}…`);
    }
  }, [ckbAddress, walletName, hostName]);

  function handleModeChange(next: RoomType) {
    setRoomType(next);
    setError(null);
  }

  const mathPreview = useMemo(() => {
    try {
      if (roomType === "instant_split") {
        const total = ckbToShannons(Math.max(1, totalBillCkb || 1));
        const res = calculateInstantSplit({
          totalBillShannons: total,
          targetPayers: Math.max(2, targetPayers || 2),
          includeHostInSplit,
        });
        return { kind: "instant" as const, res };
      }

      const rate = ckbToShannons(Math.max(1, ratePerMinCkb || 1));
      return {
        kind: "stream" as const,
        splits: [1, 2, 3].map((n) => ({
          n,
          data: calculateLiveSplit({
            ratePerMinShannons: rate,
            activeParticipants: n,
            includeHostInSplit,
          }),
        })),
      };
    } catch {
      return null;
    }
  }, [roomType, ratePerMinCkb, totalBillCkb, targetPayers, includeHostInSplit]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!isConnected || !ckbAddress) {
      setError("Please connect your wallet before creating a room.");
      openCccModal();
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        roomType,
        ...(roomType === "instant_split"
          ? { totalBillCkb: Number(totalBillCkb), targetPayers: Number(targetPayers) }
          : { ratePerMinCkb: Number(ratePerMinCkb), maxParticipants }),
        includeHostInSplit,
        hostName: hostName.trim() || "Host",
        hostWalletAddress: ckbAddress,
        ...(password.trim() ? { password: password.trim() } : {}),
        ...(resourceUrl.trim() ? { resourceUrl: resourceUrl.trim() } : {}),
        ...(resourceNotes.trim() ? { resourceNotes: resourceNotes.trim() } : {}),
      };

      const res = await api.createRoom(payload);
      localStorage.setItem(`livesplit:host:${res.room.id}`, res.hostToken);
      router.push(`/room/${res.room.id}`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : (err as Error).message || "Could not create room."
      );
      setSubmitting(false);
    }
  }

  if (!isConnected || !ckbAddress) {
    return (
      <main className="wrap fade" style={{ padding: "96px 24px", maxWidth: 560 }}>
        <div className="card" style={{ textAlign: "center", padding: 40 }}>
          <h2>Connect your wallet first</h2>
          <p className="sub" style={{ margin: "12px auto 24px" }}>
            Hosts need a CKB wallet to create rooms, collect payments, and withdraw funds.
          </p>
          <button type="button" className="pill blue" onClick={openCccModal}>
            Connect wallet
          </button>
        </div>
      </main>
    );
  }

  const isBill = roomType === "instant_split";

  return (
    <main className="wrap fade" style={{ padding: "64px 24px", maxWidth: 760 }}>
      <div className="eyebrow">Create</div>
      <h2>What are you splitting?</h2>

      <div style={{ marginTop: 32 }}>
        {MODES.map((m) => (
          <div
            key={m.id}
            className={`acc ${roomType === m.id ? "sel" : ""}`}
            onClick={() => handleModeChange(m.id)}
            role="button"
            tabIndex={0}
            aria-expanded={roomType === m.id}
            onKeyDown={(e) => e.key === "Enter" && handleModeChange(m.id)}
          >
            <div>
              <div className="ico">
                <b>{m.glyph}</b>
              </div>
              <div>
                <h3>
                  {m.title}
                  {m.badge && <em>{m.badge}</em>}
                </h3>
                <p>{m.desc}</p>
              </div>
              <span className="plus">+</span>
            </div>
            <div className="body">
              <div>{m.detail}</div>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="form">
        <div className="row">
          <label>
            Room title
            <input
              className="f"
              required
              minLength={2}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Friday dinner"
            />
            <span className="chips">
              {TITLE_PRESETS[roomType].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className="chip"
                  onClick={() => {
                    setTitle(p.title);
                    if (p.bill) setTotalBillCkb(p.bill);
                    if (p.payers) setTargetPayers(p.payers);
                  }}
                >
                  {p.label}
                </button>
              ))}
            </span>
          </label>

          <label>
            Your display name
            <input
              className="f"
              required
              maxLength={60}
              value={hostName}
              onChange={(e) => setHostName(e.target.value)}
              placeholder="Your name"
            />
            <span className="mut" style={{ fontSize: 12 }}>
              Wallet: {ckbAddress.slice(0, 10)}…{ckbAddress.slice(-6)}
            </span>
          </label>
        </div>

        <div className="row">
          {isBill ? (
            <>
              <label>
                Total bill (CKB)
                <input
                  className="f"
                  type="number"
                  min={1}
                  max={1000000}
                  required
                  value={totalBillCkb}
                  onChange={(e) => setTotalBillCkb(Number(e.target.value))}
                />
                <span className="mut" style={{ fontSize: 13 }}>
                  ≈ {formatUsd(ckbToShannons(Math.max(1, totalBillCkb || 1)), CKB_USD_RATE)}
                </span>
              </label>

              <label>
                People splitting (2–20)
                <input
                  className="f"
                  type="number"
                  min={2}
                  max={20}
                  required
                  value={targetPayers}
                  onChange={(e) => setTargetPayers(Number(e.target.value))}
                />
              </label>
            </>
          ) : (
            <>
              <label>
                Room rate (CKB / min)
                <input
                  className="f"
                  type="number"
                  min={1}
                  max={100000}
                  required
                  value={ratePerMinCkb}
                  onChange={(e) => setRatePerMinCkb(Number(e.target.value))}
                />
                <span className="mut" style={{ fontSize: 13 }}>
                  ≈ {formatUsd(ckbToShannons(Math.max(1, ratePerMinCkb || 1)), CKB_USD_RATE)} / min
                </span>
              </label>

              <label>
                Max participants (1–5)
                <input
                  className="f"
                  type="number"
                  min={1}
                  max={5}
                  required
                  value={maxParticipants}
                  onChange={(e) => setMaxParticipants(Number(e.target.value))}
                />
                <span className="mut" style={{ fontSize: 12 }}>
                  Up to 5 guests can join instantly with no wallet setup.
                </span>
              </label>
            </>
          )}
        </div>

        <div className="switch">
          <div>
            <b style={{ display: "block", fontSize: 14 }}>Include me (host) in the split</b>
            <small className="mut">
              {includeHostInSplit
                ? "You split the cost equally with everyone else."
                : "Guests cover 100% of the cost."}
            </small>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={includeHostInSplit}
            className={`switch-btn ${includeHostInSplit ? "on" : ""}`}
            onClick={() => setIncludeHostInSplit((v) => !v)}
          >
            <span />
          </button>
        </div>

        {mathPreview && (
          <div className="prev">
            {mathPreview.kind === "instant" ? (
              <>
                <div>
                  <b>{formatCkb(mathPreview.res.perPersonShareShannons)}</b>
                  <small>each person pays</small>
                </div>
                <div>
                  <b>{mathPreview.res.expectedParticipantPayers}</b>
                  <small>
                    friend{mathPreview.res.expectedParticipantPayers === 1 ? "" : "s"} paying you
                  </small>
                </div>
                <div>
                  <b>0 Fee</b>
                  <small>instant settlement</small>
                </div>
              </>
            ) : (
              mathPreview.splits.map(({ n, data }) => (
                <div key={n}>
                  <b>{formatCkb(data.perMinShannons)}/m</b>
                  <small>
                    with {n} {n === 1 ? "person" : "people"} (÷{data.divisor})
                  </small>
                </div>
              ))
            )}
          </div>
        )}

        <div className="row">
          <label>
            Password (optional)
            <input
              className="f"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave blank for open link"
            />
          </label>

          {!isBill && (
            <label>
              Private link (optional)
              <input
                className="f"
                type="url"
                value={resourceUrl}
                onChange={(e) => setResourceUrl(e.target.value)}
                placeholder="https://meet.google.com/…"
              />
            </label>
          )}
        </div>

        {!isBill && (
          <label>
            Private notes (unlocked only while paying)
            <textarea
              className="f"
              rows={2}
              maxLength={1000}
              value={resourceNotes}
              onChange={(e) => setResourceNotes(e.target.value)}
              placeholder="Lobby code, study doc password, or instructions…"
            />
          </label>
        )}

        {error && <div className="err-banner">{error}</div>}

        <button
          type="submit"
          disabled={submitting}
          className="pill blue"
          style={{ justifySelf: "start" }}
        >
          {submitting ? "Creating room…" : "Create room"}
        </button>
      </form>
    </main>
  );
}
