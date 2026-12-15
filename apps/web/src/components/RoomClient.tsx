"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatCkb, formatUsd, type WalletMode } from "@livesplit/shared";
import {
  api,
  ApiError,
  CKB_USD_RATE,
  type GetRoomResponse,
} from "@/lib/api";
import { useRoomSocket } from "@/lib/useRoomSocket";
import { FiberLedger } from "./FiberLedger";
import { FlowVisualizer } from "./FlowVisualizer";
import { HostPayoutCard } from "./HostPayoutCard";
import { InstantSplitPanel } from "./InstantSplitPanel";
import { ParticipantList } from "./ParticipantList";
import { useWallet } from "./Providers";
import { SharedAiPanel } from "./SharedAiPanel";

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function RoomClient({ roomId }: { roomId: string }) {
  const router = useRouter();
  const {
    isConnected: isCccConnected,
    ckbAddress,
    walletName,
    openCccModal,
    byonRpcUrl,
    setByonRpcUrl,
    refreshBalance,
  } = useWallet();

  const [hostToken, setHostToken] = useState<string | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [participantId, setParticipantId] = useState<string | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  const [preview, setPreview] = useState<GetRoomResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [joinWalletMode, setJoinWalletMode] = useState<WalletMode>("ccc_bridge");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [rateDroppedFlash, setRateDroppedFlash] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const prevPerMinRef = useRef<number | null>(null);

  useEffect(() => {
    setHostToken(localStorage.getItem(`livesplit:host:${roomId}`));
    setSessionToken(localStorage.getItem(`livesplit:session:${roomId}`));
    setParticipantId(localStorage.getItem(`livesplit:pid:${roomId}`));
    setAuthLoaded(true);
  }, [roomId]);

  useEffect(() => {
    if (isCccConnected && ckbAddress) {
      if (!displayName) {
        setDisplayName(
          walletName ? `${walletName} User` : `${ckbAddress.slice(0, 8)}…`
        );
      }
    }
  }, [isCccConnected, ckbAddress, walletName, displayName]);

  useEffect(() => {
    if (!authLoaded) return;
    let active = true;
    async function load() {
      try {
        const res = await api.getRoom(roomId, {
          hostToken: hostToken ?? undefined,
          sessionToken: sessionToken ?? undefined,
        });
        if (active) setPreview(res);
      } catch (err) {
        if (active) {
          setLoadError(
            err instanceof ApiError ? err.message : "Could not load room."
          );
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [roomId, authLoaded, hostToken, sessionToken]);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1_000);
    return () => clearInterval(t);
  }, []);

  const isHost = Boolean(hostToken);
  const isParticipant = Boolean(sessionToken && participantId);
  const role: "host" | "participant" | "viewer" = isHost
    ? "host"
    : isParticipant
      ? "participant"
      : "viewer";

  const { connected, state } = useRoomSocket({
    roomId,
    token: hostToken ?? sessionToken,
    role,
    sendHeartbeat: isParticipant && !isHost,
    onEvent: (evt) => {
      if (evt.type === "tick_settled") {
        void refreshBalance();
      }
    },
  });

  const room = state.room ?? preview?.room ?? null;
  const currentParticipant = state.participants.find(
    (p) => p.id === participantId
  );
  const isActiveParticipant = Boolean(
    currentParticipant && currentParticipant.status !== "left"
  );

  useEffect(() => {
    const cur = state.liveSplit?.perMinShannons ?? null;
    if (
      cur !== null &&
      cur > 0 &&
      prevPerMinRef.current !== null &&
      prevPerMinRef.current > 0 &&
      cur < prevPerMinRef.current
    ) {
      setRateDroppedFlash(true);
      const timer = setTimeout(() => setRateDroppedFlash(false), 3_000);
      prevPerMinRef.current = cur;
      return () => clearTimeout(timer);
    }
    if (cur !== null && cur > 0) prevPerMinRef.current = cur;
  }, [state.liveSplit?.perMinShannons]);

  async function handleCopyInvite() {
    const url = `${window.location.origin}/room/${roomId}`;
    await navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2_000);
  }

  async function handleCopyRoomId() {
    await navigator.clipboard.writeText(roomId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2_000);
  }

  async function handleJoinSubmit(e: React.FormEvent) {
    e.preventDefault();
    setJoinError(null);

    if (!isCccConnected || !ckbAddress) {
      setJoinError("Please connect your wallet before joining and paying.");
      openCccModal();
      return;
    }

    setJoining(true);
    try {
      const res = await api.joinRoom(roomId, {
        displayName: displayName.trim() || walletName || "Participant",
        walletMode: joinWalletMode,
        ckbAddress,
        byonRpcUrl: joinWalletMode === "byon_rpc" ? byonRpcUrl.trim() : null,
        ...(password ? { password } : {}),
      });
      localStorage.setItem(`livesplit:session:${roomId}`, res.sessionToken);
      localStorage.setItem(`livesplit:pid:${roomId}`, res.participant.id);
      setSessionToken(res.sessionToken);
      setParticipantId(res.participant.id);
    } catch (err) {
      setJoinError(
        err instanceof ApiError ? err.message : (err as Error).message
      );
    } finally {
      setJoining(false);
    }
  }

  async function handleLeave() {
    if (!sessionToken) return;
    setBusyAction(true);
    try {
      const res = await api.leaveRoom(roomId, sessionToken);
      router.push(res.receiptUrl);
    } catch (err) {
      console.error(err);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleEndSession() {
    if (!hostToken) return;
    setBusyAction(true);
    try {
      const res = await api.endRoom(roomId, hostToken);
      router.push(res.receiptUrl);
    } catch (err) {
      console.error(err);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleToggleHostSplit() {
    if (!hostToken || !room) return;
    try {
      await api.updateSettings(roomId, hostToken, !room.includeHostInSplit);
    } catch (err) {
      console.error(err);
    }
  }

  async function handleKick(targetId: string) {
    if (!hostToken) return;
    try {
      await api.kickParticipant(roomId, hostToken, targetId);
    } catch (err) {
      console.error(err);
    }
  }

  if (loadError) {
    return (
      <main className="wrap fade" style={{ padding: "96px 24px", maxWidth: 560 }}>
        <div className="card" style={{ textAlign: "center", padding: 40 }}>
          <h2>Room unavailable</h2>
          <p className="sub" style={{ margin: "12px auto 24px" }}>
            {loadError}
          </p>
          <Link href="/" className="pill blue">
            Back to home
          </Link>
        </div>
      </main>
    );
  }

  if (!room || !authLoaded) {
    return (
      <main
        className="wrap fade"
        style={{ padding: "96px 24px", textAlign: "center" }}
      >
        <p className="mut">Loading room…</p>
      </main>
    );
  }

  if (room.status === "ended" || state.endedReceiptUrl) {
    return (
      <main className="wrap fade" style={{ padding: "96px 24px", maxWidth: 560 }}>
        <div className="card" style={{ textAlign: "center", padding: 40 }}>
          <div className="eyebrow">Completed</div>
          <h2>{room.title}</h2>
          <p className="sub" style={{ margin: "12px auto 24px" }}>
            This session has ended and all payments are complete.
          </p>
          <Link href={`/receipt/${room.id}`} className="pill blue">
            View verified receipt
          </Link>
        </div>
      </main>
    );
  }

  // WALLET GATE — no transactions, room entry, or live ledger hashes without a connected wallet
  if (!isCccConnected || !ckbAddress) {
    const projectedRate =
      preview?.projectedJoinSplit?.perMinShannons ?? room.ratePerMinShannons;
    const projectedTick = preview?.projectedJoinSplit?.tickShannons ?? 0;

    return (
      <main className="wrap fade" style={{ padding: "84px 24px", maxWidth: 560 }}>
        <div className="card" style={{ textAlign: "center", padding: 40 }}>
          <span className="live">
            {room.roomType === "shared_ai"
              ? "Shared AI room"
              : room.roomType === "instant_split"
                ? "Instant bill split"
                : "Live shared session"}
          </span>
          <h2 style={{ margin: "16px 0 8px" }}>{room.title}</h2>
          <p className="mut" style={{ marginBottom: 8 }}>
            Hosted by {room.hostName} ·{" "}
            {room.roomType === "instant_split" && preview?.instantSplit
              ? `share ${formatCkb(preview.instantSplit.perPersonShareShannons)} (${formatUsd(preview.instantSplit.perPersonShareShannons, CKB_USD_RATE)})`
              : `${formatCkb(projectedRate)}/min each (${formatCkb(projectedTick)} every 5s)`}
          </p>
          <p className="sub" style={{ margin: "0 auto 24px", fontSize: 14 }}>
            Connect your CKB wallet before joining this room, paying your share,
            or viewing live transaction details.
          </p>
          <button
            type="button"
            className="pill blue"
            onClick={openCccModal}
          >
            Connect wallet to continue
          </button>
        </div>
      </main>
    );
  }

  // JOIN GATE
  if (!isHost && !isParticipant) {
    const projectedRate =
      preview?.projectedJoinSplit?.perMinShannons ?? room.ratePerMinShannons;
    const projectedTick = preview?.projectedJoinSplit?.tickShannons ?? 0;

    return (
      <main className="wrap fade" style={{ padding: "72px 24px", maxWidth: 560 }}>
        <span className="live">
          {room.roomType === "shared_ai"
            ? "Shared AI room"
            : room.roomType === "instant_split"
              ? "Instant bill split"
              : "Live shared session"}
        </span>
        <h2 style={{ margin: "16px 0 4px" }}>{room.title}</h2>
        <p className="mut">
          Hosted by {room.hostName} ·{" "}
          {room.roomType === "instant_split" && preview?.instantSplit
            ? `your share is ${formatCkb(preview.instantSplit.perPersonShareShannons)} (${formatUsd(preview.instantSplit.perPersonShareShannons, CKB_USD_RATE)})`
            : `currently ${formatCkb(projectedRate)}/min each (${formatCkb(projectedTick)} every 5s)`}
        </p>

        <form onSubmit={handleJoinSubmit} className="form">
          <label>
            Display name
            <input
              className="f"
              required
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Alex"
            />
          </label>

          {room.hasPassword && (
            <label>
              Room password
              <input
                className="f"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter room password"
              />
            </label>
          )}

          <label>
            Payment method
            <select
              className="f"
              value={joinWalletMode}
              onChange={(e) => setJoinWalletMode(e.target.value as WalletMode)}
            >
              <option value="ccc_bridge">
                Connected CKB wallet ({walletName ?? `${ckbAddress.slice(0, 8)}…`})
              </option>
              <option value="byon_rpc">Advanced: own Fiber node</option>
            </select>
          </label>

          {joinWalletMode === "byon_rpc" && (
            <label>
              Fiber RPC URL
              <input
                className="f"
                type="url"
                required
                value={byonRpcUrl}
                onChange={(e) => setByonRpcUrl(e.target.value)}
                placeholder="https://your-fiber-node.example.com"
              />
            </label>
          )}

          {joinError && <div className="err-banner">{joinError}</div>}

          <button
            type="submit"
            disabled={joining}
            className="pill blue"
            style={{ justifySelf: "start" }}
          >
            {joining
              ? "Joining room…"
              : room.roomType === "instant_split"
                ? "Join and pay your share"
                : "Join and start paying"}
          </button>
        </form>
      </main>
    );
  }

  // LIVE DASHBOARD
  const elapsedMs = Math.max(0, nowMs - room.createdAt);
  const perMinShannons = state.liveSplit?.perMinShannons ?? 0;
  const tickShannons = state.liveSplit?.tickShannons ?? 0;

  return (
    <main className="wrap fade" style={{ padding: "40px 24px" }}>
      <div className="bar" style={{ justifyContent: "space-between" }}>
        <div className="bar">
          <span className="live">Live session</span>
          <b>{formatElapsed(elapsedMs)}</b>
          <span className={connected ? "ok" : "mut"} style={{ fontSize: 14 }}>
            ● {connected ? "Connected" : "Reconnecting…"}
          </span>
        </div>

        <div className="bar">
          <button
            type="button"
            className="pill grey sm"
            onClick={() => void handleCopyInvite()}
          >
            {copiedLink ? "Copied ✓" : "Copy invite link"}
          </button>

          {isHost ? (
            <button
              type="button"
              disabled={busyAction}
              className="pill danger sm"
              onClick={() => void handleEndSession()}
            >
              End session
            </button>
          ) : (
            <button
              type="button"
              disabled={busyAction || !isActiveParticipant}
              className="pill blue sm"
              onClick={() => void handleLeave()}
            >
              Leave and stop billing
            </button>
          )}
        </div>
      </div>

      <div className="bar" style={{ justifyContent: "space-between", marginTop: 18, gap: 12 }}>
        <h2 style={{ margin: 0 }}>{room.title}</h2>
        <div
          className="bar"
          style={{
            gap: 8,
            padding: "6px 10px 6px 14px",
            border: "1px solid var(--edge)",
            borderRadius: 999,
            background: "var(--paper)",
          }}
        >
          <span className="mut" style={{ fontSize: 11, fontFamily: "var(--mono)", textTransform: "uppercase" }}>
            Room ID
          </span>
          <code style={{ fontFamily: "var(--mono)", fontSize: 13, fontWeight: 600 }}>
            {room.id}
          </code>
          <button
            type="button"
            className="pill grey xs"
            onClick={() => void handleCopyRoomId()}
            title="Copy unique Room ID to join from the home page"
          >
            {copiedId ? "Copied ✓" : "Copy ID"}
          </button>
        </div>
      </div>

      {room.roomType !== "instant_split" && (
        <div className="metrics">
          <div className="card">
            <small>Room rate</small>
            <b>{formatCkb(room.ratePerMinShannons)}/m</b>
          </div>
          <div className={`card ${rateDroppedFlash ? "drop" : ""}`}>
            <small>
              Cost per person {rateDroppedFlash ? "· dropped!" : ""}
            </small>
            <b>
              {perMinShannons > 0
                ? `${formatCkb(perMinShannons)}/m`
                : "Waiting"}
            </b>
            {tickShannons > 0 && (
              <small>
                {formatCkb(tickShannons)} / 5s · ÷{state.liveSplit?.divisor ?? 1}
              </small>
            )}
          </div>
          <div className="card">
            <small>Paid to host</small>
            <b>{formatCkb(state.totals.totalSettledShannons)}</b>
          </div>
          <div className="card">
            <small>Payments</small>
            <b>{state.totals.settledTicksCount}</b>
          </div>
        </div>
      )}

      <div className="layout" style={{ marginTop: 20 }}>
        <div className="stack">
          {room.roomType === "instant_split" ? (
            <InstantSplitPanel
              room={room}
              totals={state.totals}
              ticks={state.recentTicks}
              isHost={isHost}
              participantId={participantId}
              sessionToken={sessionToken}
              onCopyInvite={() => void handleCopyInvite()}
              copiedLink={copiedLink}
            />
          ) : (
            <FlowVisualizer
              hostName={room.hostName}
              participants={state.participants}
              lastSettledTick={state.lastSettledTick}
              totalSettledShannons={state.totals.totalSettledShannons}
            />
          )}

          {room.roomType === "shared_ai" && (
            <SharedAiPanel
              roomId={room.id}
              messages={state.aiMessages}
              isHost={isHost}
              isActiveParticipant={isActiveParticipant}
              hostToken={hostToken}
              sessionToken={sessionToken}
            />
          )}

          {room.roomType === "universal" &&
            (state.gatedResource?.resourceUrl ||
              state.gatedResource?.resourceNotes) && (
              <div className="card stack" style={{ gap: 10 }}>
                <div className="bar" style={{ justifyContent: "space-between" }}>
                  <h3 style={{ margin: 0 }}>Unlocked room access</h3>
                  <span className="badge ok">Active</span>
                </div>
                {state.gatedResource.resourceUrl && (
                  <a
                    href={state.gatedResource.resourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: "var(--blue2)", textDecoration: "underline" }}
                  >
                    {state.gatedResource.resourceUrl} ↗
                  </a>
                )}
                {state.gatedResource.resourceNotes && (
                  <p style={{ whiteSpace: "pre-wrap", fontSize: 14 }}>
                    {state.gatedResource.resourceNotes}
                  </p>
                )}
              </div>
            )}

          <FiberLedger ticks={state.recentTicks} />
        </div>

        <div className="stack">
          <ParticipantList
            participants={state.participants}
            currentParticipantId={participantId}
            isHost={isHost}
            nowMs={nowMs}
            onKick={isHost ? (pid) => void handleKick(pid) : undefined}
          />

          {isHost && (
            <HostPayoutCard
              roomId={room.id}
              hostToken={hostToken}
              liveGrossShannons={state.totals.totalSettledShannons}
            />
          )}

          {isHost && room.roomType !== "instant_split" && (
            <div className="card">
              <div className="switch" style={{ padding: 0, border: 0, background: "none" }}>
                <div>
                  <b style={{ display: "block", fontSize: 14 }}>
                    Include host in split
                  </b>
                  <small className="mut">Updates on next 5s payment</small>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={room.includeHostInSplit}
                  className={`switch-btn ${room.includeHostInSplit ? "on" : ""}`}
                  onClick={() => void handleToggleHostSplit()}
                >
                  <span />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
