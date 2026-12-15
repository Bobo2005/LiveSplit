"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatCkb } from "@livesplit/shared";
import { api, type RoomHistoryItem } from "@/lib/api";
import { useWallet } from "./Providers";

type Filter = "All" | "Live now" | "Completed" | "My sessions";

export function HistoryClient() {
  const { isConnected, ckbAddress, openCccModal } = useWallet();
  const [items, setItems] = useState<RoomHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const [localRoomIds, setLocalRoomIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const ids = new Set<string>();
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (
          key?.startsWith("livesplit:host:") ||
          key?.startsWith("livesplit:session:")
        ) {
          const id = key.split(":")[2];
          if (id) ids.add(id);
        }
      }
    } catch {
      // Ignore storage access errors
    }
    setLocalRoomIds(ids);
  }, []);

  async function loadHistory() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listRooms(ckbAddress);
      setItems(res.rooms);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load session history."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadHistory();
  }, [ckbAddress]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === "Live now" && item.room.status !== "active") return false;
      if (filter === "Completed" && item.room.status !== "ended") return false;
      if (filter === "My sessions") {
        const isHostWallet =
          Boolean(ckbAddress) && item.room.hostWalletAddress === ckbAddress;
        const isLocal = localRoomIds.has(item.room.id);
        if (!isHostWallet && !isLocal) return false;
      }
      if (q) {
        const hit =
          item.room.title.toLowerCase().includes(q) ||
          item.room.hostName.toLowerCase().includes(q) ||
          item.room.id.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [items, filter, query, ckbAddress, localRoomIds]);

  return (
    <main className="wrap fade" style={{ padding: "56px 24px" }}>
      <div className="bar" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="eyebrow">History</div>
          <h2>Past &amp; live sessions</h2>
        </div>
        <div className="bar">
          <button
            type="button"
            className="pill grey sm"
            onClick={() => void loadHistory()}
          >
            Refresh
          </button>
          <Link href="/create" className="pill blue sm">
            New room
          </Link>
        </div>
      </div>

      <div
        className="bar"
        style={{ justifyContent: "space-between", margin: "24px 0" }}
      >
        <div className="chips">
          {(["All", "Live now", "Completed", "My sessions"] as const).map(
            (x) => (
              <button
                key={x}
                type="button"
                className={`chip ${filter === x ? "on" : ""}`}
                onClick={() => setFilter(x)}
              >
                {x}
              </button>
            )
          )}
        </div>

        <input
          className="f"
          style={{ maxWidth: 280 }}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search room, host, or ID…"
          aria-label="Search sessions"
        />
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: 48 }}>
          <span className="mut">Loading sessions…</span>
        </div>
      ) : error ? (
        <div className="err-banner">{error}</div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: 48 }}>
          <b style={{ display: "block", marginBottom: 8 }}>
            No matching sessions
          </b>
          <p className="mut" style={{ marginBottom: 20 }}>
            Create a room to start splitting live.
          </p>
          <Link href="/create" className="pill blue sm">
            Create a room
          </Link>
        </div>
      ) : (
        <div className="stack">
          {filtered.map(
            ({ room, totals, participantsCount, canViewReceipt, payoutSummary }) => {
              const isLive = room.status === "active";
              const isMine =
                Boolean(canViewReceipt) ||
                (Boolean(ckbAddress) &&
                  room.hostWalletAddress === ckbAddress) ||
                localRoomIds.has(room.id);

              return (
                <div
                  key={room.id}
                  className="card bar"
                  style={{ justifyContent: "space-between" }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="bar" style={{ gap: 8, marginBottom: 6 }}>
                      <b>{room.title}</b>
                      <code
                        style={{
                          fontFamily: "var(--mono)",
                          fontSize: 11,
                          padding: "2px 7px",
                          borderRadius: 999,
                          background: "var(--bg)",
                          border: "1px solid var(--edge)",
                          color: "var(--mut)",
                        }}
                        title="Unique Room ID"
                      >
                        ID: {room.id}
                      </code>
                      <span className={`badge ${isLive ? "ok" : ""}`}>
                        {isLive ? "Live now" : "Completed"}
                      </span>
                      {isConnected && isMine && payoutSummary?.alreadyWithdrawn ? (
                        <span className="badge ok">Paid out ✓</span>
                      ) : isConnected && isMine && payoutSummary?.canWithdraw ? (
                        <span className="badge blue">Ready to withdraw</span>
                      ) : null}
                    </div>
                    <div className="mut" style={{ fontSize: 14 }}>
                      Hosted by {room.hostName} · Created{" "}
                      {new Date(room.createdAt).toLocaleString(undefined, {
                        month: "short",
                        day: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      · {participantsCount}{" "}
                      {participantsCount === 1 ? "person" : "people"}
                      {isConnected && isMine && (
                        <>
                          {" "}
                          · {formatCkb(totals.totalSettledShannons)} (
                          {totals.settledTicksCount} payment
                          {totals.settledTicksCount === 1 ? "" : "s"})
                        </>
                      )}
                    </div>
                  </div>

                  <div className="bar">
                    {isConnected ? (
                      <>
                        {isLive && (
                          <Link
                            className="pill blue sm"
                            href={`/room/${room.id}`}
                          >
                            Open room
                          </Link>
                        )}
                        {isMine ? (
                          <Link
                            className="pill grey sm"
                            href={`/receipt/${room.id}`}
                          >
                            Receipt
                          </Link>
                        ) : (
                          <span className="badge" title="Only the room host or participants can view this receipt">
                            Private
                          </span>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        className="pill grey sm"
                        onClick={openCccModal}
                      >
                        Connect to view
                      </button>
                    )}
                  </div>
                </div>
              );
            }
          )}
        </div>
      )}
    </main>
  );
}
