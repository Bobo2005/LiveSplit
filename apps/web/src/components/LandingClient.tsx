"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatCkb } from "@livesplit/shared";
import { api, CKB_USD_RATE, type RecentProofItem } from "@/lib/api";

function extractRoomId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  const match = trimmed.match(/\/room\/([a-zA-Z0-9_-]+)/);
  if (match?.[1]) return match[1];
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, "");
}

function CostFigure() {
  const ROOM_RATE = 6;
  const [n, setN] = useState(1);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (touched) return;
    const k = setInterval(() => setN((v) => (v % 5) + 1), 1800);
    return () => clearInterval(k);
  }, [touched]);

  const each = ROOM_RATE / n;
  const usd = `$${(each * CKB_USD_RATE).toFixed(2)}`;

  return (
    <div
      className="sheet reveal"
      aria-label="Interactive figure: cost per person"
    >
      <div className="fig-cap">
        <span>Fig. 01 / Cost per person</span>
        <span>Room rate {ROOM_RATE.toFixed(2)} CKB/min</span>
      </div>
      <div className="fig-num">
        {each.toFixed(2)}
        <small> CKB/min each</small>
      </div>
      <div className="mut" style={{ fontSize: 15 }}>
        ≈ {usd} a minute · {n} {n === 1 ? "person" : "people"} in the room
      </div>
      <div className="split" aria-hidden>
        {Array.from({ length: n }, (_, i) => (
          <i key={i} className={i === n - 1 && n > 1 ? "new" : ""}>
            {each.toFixed(1)}
          </i>
        ))}
      </div>
      <div className="dim">
        {ROOM_RATE.toFixed(2)} CKB split {n} {n === 1 ? "way" : "ways"}
      </div>
      <input
        type="range"
        min={1}
        max={5}
        value={n}
        aria-label="People in the room"
        onChange={(e) => {
          setTouched(true);
          setN(Number(e.target.value));
        }}
      />
      <div className="who">
        <span>1 person</span>
        <span>Drag to add people</span>
        <span>5</span>
      </div>
    </div>
  );
}

function LivePaymentsFeed() {
  const [proofs, setProofs] = useState<RecentProofItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await api.listRecentProofs();
        if (active) setProofs(res.proofs.slice(0, 5));
      } catch {
        if (active) setProofs([]);
      } finally {
        if (active) setLoaded(true);
      }
    }
    void load();
    const timer = setInterval(load, 8_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  if (!loaded) {
    return (
      <div className="feed">
        <div className="feed-row">
          <span>—</span>
          <span className="mut">Loading recent settled payments…</span>
          <span />
        </div>
      </div>
    );
  }

  if (proofs.length === 0) {
    return (
      <div className="feed">
        <div className="feed-row">
          <span>READY</span>
          <span className="mut">
            No payments recorded yet. Create or join a room to see live settled
            hashes appear here.
          </span>
          <Link href="/create" style={{ color: "var(--acc)" }}>
            Start →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="feed" aria-live="polite">
      {proofs.map((p) => (
        <Link key={p.id} href={`/receipt/${p.roomId}`} className="feed-row">
          <span>
            {new Date(p.createdAt).toLocaleTimeString([], { hour12: false })}
          </span>
          <span>
            {p.paymentHash.slice(0, 12)}… settled · {formatCkb(p.amountShannons)}{" "}
            · fee 0.00
          </span>
          <em>verified ✓</em>
        </Link>
      ))}
    </div>
  );
}

const STEPS = [
  [
    "Create",
    "Name the room, set a rate or a bill, and connect the wallet that gets paid.",
  ],
  [
    "Share",
    "Send one link. Friends join as guests in one click, or bring their own wallet.",
  ],
  [
    "Split",
    "Every 5 seconds the rate is divided by whoever is in. Someone joins, everyone pays less.",
  ],
  [
    "Prove",
    "Leave and billing stops. Your receipt carries a hash your browser can verify.",
  ],
] as const;

export function LandingClient() {
  const router = useRouter();
  const [joinInput, setJoinInput] = useState("");

  function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    const id = extractRoomId(joinInput);
    if (!id) return;
    router.push(`/room/${id}`);
  }

  return (
    <>
      <section className="wrap hero fade">
        <div>
          <div className="eyebrow">
            <b>LS—01</b>
            <span>Live group payments</span>
          </div>
          <h1>Pay your share, to the second.</h1>
          <p className="lead">
            Share a room, a bill or a subscription. The cost splits across
            everyone inside, updates every 5 seconds, and stops when you leave.
            No fees.
          </p>

          <div className="cta">
            <Link href="/create" className="pill blue">
              Create a room
            </Link>
            <Link href="/create?mode=instant_split" className="pill">
              Split a bill
            </Link>
          </div>

          <form
            className="cta"
            style={{ marginTop: 12 }}
            onSubmit={handleJoin}
          >
            <input
              className="f"
              style={{ flex: 1, minWidth: 180 }}
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
              placeholder="Have a link? Paste a room ID"
              aria-label="Room link or ID"
            />
            <button type="submit" className="pill grey">
              Join
            </button>
          </form>

          <div className="specs">
            <div>
              <b>0.00</b>
              <small>Fee per payment</small>
            </div>
            <div>
              <b>5 s</b>
              <small>Billing tick</small>
            </div>
            <div>
              <b>SHA-256</b>
              <small>Receipt check</small>
            </div>
          </div>
        </div>

        <CostFigure />
      </section>

      <section className="s alt">
        <div className="wrap">
          <div className="eyebrow">
            <b>Fig. 02</b>
            <span>How a room works</span>
          </div>
          <h2>Four steps, nothing hidden.</h2>
          <div className="steps">
            {STEPS.map(([title, desc], i) => (
              <div key={title}>
                <span className="n">0{i + 1}</span>
                <h3>{title}</h3>
                <p>{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="s">
        <div className="wrap">
          <div className="eyebrow">
            <b>Fig. 03</b>
            <span>Two ways to split</span>
          </div>
          <h2>Streaming rooms or one-tap bills.</h2>
          <div className="grid2">
            <Link className="card" href="/create?mode=shared_ai">
              <span className="ico">
                <b>5 s</b>
              </span>
              <h3>Pay-as-you-go rooms</h3>
              <p>Shared AI chat, tutoring, coworking, gaming lobbies.</p>
              <dl className="spec">
                <div>
                  <dt>Billing</dt>
                  <dd>Every 5 seconds</dd>
                </div>
                <div>
                  <dt>Cost</dt>
                  <dd>Rate ÷ people</dd>
                </div>
                <div>
                  <dt>On leave</dt>
                  <dd>Stops at once</dd>
                </div>
              </dl>
            </Link>

            <Link className="card" href="/create?mode=instant_split">
              <span className="ico">
                <b>÷</b>
              </span>
              <h3>One-tap bill split</h3>
              <p>Dinner, concert tickets, shared subscriptions.</p>
              <dl className="spec">
                <div>
                  <dt>Billing</dt>
                  <dd>Once, per person</dd>
                </div>
                <div>
                  <dt>Cost</dt>
                  <dd>Total ÷ people</dd>
                </div>
                <div>
                  <dt>Done when</dt>
                  <dd>Bar hits 100%</dd>
                </div>
              </dl>
            </Link>
          </div>
        </div>
      </section>

      <section className="s alt">
        <div className="wrap">
          <div className="eyebrow">
            <b className="live">Live</b>
            <span>Fig. 04 / Recent payments</span>
          </div>
          <h2>What the network settled lately.</h2>
          <p className="sub">
            Every row below carries a real payment hash. Click it to open the
            receipt or verify it on the Proof page.
          </p>
          <LivePaymentsFeed />
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <h2>Start a room in under a minute.</h2>
          <p>Connect a wallet, set a rate, share the link.</p>
          <div className="cta">
            <Link href="/create" className="pill">
              Create a room
            </Link>
            <Link
              href="/proof"
              className="pill"
              style={{ background: "none", color: "var(--bg)" }}
            >
              Verify a payment
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
