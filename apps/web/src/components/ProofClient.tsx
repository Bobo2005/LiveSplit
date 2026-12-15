"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatCkb } from "@livesplit/shared";
import { api, type RecentProofItem } from "@/lib/api";
import { verifyPreimageBrowser } from "@/lib/verifyPreimage";
import { useWallet } from "./Providers";

function extractRoomId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  const match = trimmed.match(/\/(?:room|receipt)\/([a-zA-Z0-9_-]+)/);
  if (match?.[1]) return match[1];
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, "");
}

export function ProofClient() {
  const router = useRouter();
  const { isConnected, ckbAddress, openCccModal } = useWallet();
  const [pre, setPre] = useState("");
  const [hash, setHash] = useState("");
  const [res, setRes] = useState<null | boolean>(null);

  const [roomLookup, setRoomLookup] = useState("");
  const [proofs, setProofs] = useState<RecentProofItem[]>([]);
  const [verifiedMap, setVerifiedMap] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isConnected || !ckbAddress) {
      setProofs([]);
      setVerifiedMap({});
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    async function load() {
      try {
        const data = await api.listRecentProofs(ckbAddress);
        if (!active) return;
        setProofs(data.proofs);
        const checks: Record<string, boolean> = {};
        await Promise.all(
          data.proofs.map(async (p) => {
            checks[p.id] = await verifyPreimageBrowser(
              p.paymentPreimage,
              p.paymentHash
            );
          })
        );
        if (active) setVerifiedMap(checks);
      } catch {
        if (active) setProofs([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [isConnected, ckbAddress]);

  async function verify() {
    if (!pre.trim() || !hash.trim()) return;
    const ok = await verifyPreimageBrowser(pre.trim(), hash.trim());
    setRes(ok);
  }

  function loadExample(item: RecentProofItem) {
    setPre(item.paymentPreimage);
    setHash(item.paymentHash);
    void verifyPreimageBrowser(item.paymentPreimage, item.paymentHash).then(
      (ok) => setRes(ok)
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const id = extractRoomId(roomLookup);
    if (!id) return;
    router.push(`/receipt/${id}`);
  }

  return (
    <main
      className="wrap fade stack"
      style={{ padding: "56px 24px", maxWidth: 820, gap: 32 }}
    >
      <div>
        <div className="eyebrow">Proof</div>
        <h2>Check a payment yourself.</h2>
        <p className="sub">
          Your browser hashes the preimage and compares it with the payment
          hash. Nothing leaves this page.
        </p>
      </div>

      <div className="card">
        <div className="bar" style={{ justifyContent: "space-between" }}>
          <h3 style={{ margin: 0 }}>SHA-256 verifier</h3>
          {proofs[0] && (
            <button
              type="button"
              className="pill grey xs"
              onClick={() => loadExample(proofs[0])}
            >
              Load real example
            </button>
          )}
        </div>

        <div className="form" style={{ marginTop: 18 }}>
          <label>
            Payment preimage
            <input
              className="f"
              value={pre}
              onChange={(e) => {
                setPre(e.target.value);
                setRes(null);
              }}
              placeholder="0x…"
            />
          </label>
          <label>
            Payment hash
            <input
              className="f"
              value={hash}
              onChange={(e) => {
                setHash(e.target.value);
                setRes(null);
              }}
              placeholder="0x…"
            />
          </label>
          <button
            type="button"
            className="pill blue"
            style={{ justifySelf: "start" }}
            onClick={() => void verify()}
            disabled={!pre.trim() || !hash.trim()}
          >
            Verify
          </button>

          {res !== null &&
            (res ? (
              <div className="banner">Verified ✓ The hashes match.</div>
            ) : (
              <div className="err-banner">
                Mismatch. This preimage doesn&apos;t produce that hash.
              </div>
            ))}
        </div>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 8px" }}>Open any session receipt</h3>
        <p className="mut" style={{ fontSize: 14, marginBottom: 14 }}>
          Paste a room link or session ID to verify every payment in that room.
        </p>
        <form onSubmit={handleLookup} className="bar">
          <input
            className="f"
            style={{ flex: 1 }}
            value={roomLookup}
            onChange={(e) => setRoomLookup(e.target.value)}
            placeholder="Room link or ID…"
          />
          <button
            type="submit"
            className="pill grey sm"
            disabled={!roomLookup.trim()}
          >
            Open receipt
          </button>
        </form>
      </div>

      <div className="card led">
        <div
          className="bar"
          style={{ justifyContent: "space-between", marginBottom: 12 }}
        >
          <h3 style={{ margin: 0 }}>
            Recent verified payments ({proofs.length})
          </h3>
          <Link href="/history" className="mut" style={{ fontSize: 13 }}>
            All sessions →
          </Link>
        </div>

        {!isConnected ? (
          <div className="bar" style={{ justifyContent: "space-between", gap: 12 }}>
            <p className="mut" style={{ fontSize: 14, margin: 0 }}>
              Connect your wallet to load your own recent verified payments. You
              can still verify any preimage and hash manually above.
            </p>
            <button
              type="button"
              className="pill grey sm"
              onClick={openCccModal}
            >
              Connect wallet
            </button>
          </div>
        ) : loading ? (
          <p className="mut" style={{ fontSize: 14 }}>
            Loading recent proofs…
          </p>
        ) : proofs.length === 0 ? (
          <p className="mut" style={{ fontSize: 14 }}>
            No completed payments yet. Create or join a room to generate your
            first verifiable proof.
          </p>
        ) : (
          <div>
            {proofs.map((p) => (
              <div key={p.id} className="led-row bar" style={{ justifyContent: "space-between" }}>
                <div>
                  <div className="bar" style={{ gap: 8 }}>
                    <b>{p.participantName ?? "Participant"}</b>
                    {p.roomTitle && (
                      <Link
                        href={`/receipt/${p.roomId}`}
                        style={{ color: "var(--blue2)", fontSize: 13 }}
                      >
                        in {p.roomTitle}
                      </Link>
                    )}
                    {verifiedMap[p.id] && (
                      <span className="badge ok">Verified ✓</span>
                    )}
                  </div>
                  <code>{p.paymentHash.slice(0, 20)}…</code>
                </div>
                <div className="bar">
                  <b className="ok">{formatCkb(p.amountShannons)}</b>
                  <button
                    type="button"
                    className="pill grey xs"
                    onClick={() => loadExample(p)}
                  >
                    Verify
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
