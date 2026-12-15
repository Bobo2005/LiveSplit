"use client";

import React, { useState } from "react";
import Link from "next/link";

const FAQS = [
  [
    "How does cost splitting work?",
    "Everyone in a live room splits the per-minute rate equally every 5 seconds. The moment someone new joins, everyone's cost drops right away.",
  ],
  [
    "What happens when I leave?",
    "Click 'Leave and stop billing' anytime. Your payments stop immediately, the shared AI chat locks for you, and you get a verified personal receipt.",
  ],
  [
    "What if I close my browser tab by accident?",
    "LiveSplit detects disconnects and automatically removes you within ~10 seconds so you never keep paying for a room you left.",
  ],
  [
    "Are there any fees?",
    "Zero network fees on every split. For host payouts, LiveSplit keeps 5% and the host receives 95% (withdrawable to their own wallet or directly to a merchant).",
  ],
  [
    "Do my friends need a wallet to join?",
    "Yes — each participant connects their own CKB wallet (JoyID, MetaMask, or OKX) to join, pay into a room, and view their private bank-statement receipt. On our roadmap, users will also be able to link traditional bank accounts and cards mutually alongside their blockchain wallet.",
  ],
  [
    "How do I know a payment is real?",
    "Open any receipt or visit the Proof page. Your browser hashes every payment preimage with SHA-256 and checks it directly against the invoice's payment hash.",
  ],
];

export default function DocsPage() {
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <main
      className="wrap fade stack"
      style={{ padding: "56px 24px", maxWidth: 740, gap: 36 }}
    >
      <div>
        <div className="eyebrow">Docs</div>
        <h2>How LiveSplit works</h2>
        <p className="sub">
          Split live sessions to the second, or settle group bills in one tap —
          with zero network fees and browser-verified receipts.
        </p>
      </div>

      <div className="grid2" style={{ marginTop: 0 }}>
        <div className="card">
          <div className="ico">
            <b>5s</b>
          </div>
          <h3>Pay-as-you-go rooms</h3>
          <p>
            Shared AI rooms, live tutoring, coworking, or gated links. Split
            costs every 5 seconds and stop paying the instant you leave.
          </p>
        </div>

        <div className="card">
          <div className="ico">
            <b>÷</b>
          </div>
          <h3>Instant bill splits</h3>
          <p>
            Dinner, concert tickets, or shared subscriptions. Share one link and
            everyone settles their exact share in one tap.
          </p>
        </div>
      </div>

      <section id="faq">
        <div className="eyebrow">FAQs</div>
        <h2 style={{ fontSize: 28 }}>Frequently asked questions</h2>
        <div style={{ marginTop: 24 }}>
          {FAQS.map(([q, a], i) => (
            <div
              key={q}
              className={`acc ${openIdx === i ? "open" : ""}`}
              onClick={() => setOpenIdx(openIdx === i ? -1 : i)}
              role="button"
              tabIndex={0}
              aria-expanded={openIdx === i}
              onKeyDown={(e) =>
                e.key === "Enter" && setOpenIdx(openIdx === i ? -1 : i)
              }
            >
              <div>
                <h3 style={{ fontSize: 17 }}>{q}</h3>
                <span className="plus">+</span>
              </div>
              <div className="body">
                <div>{a}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="roadmap">
        <div className="eyebrow">Roadmap</div>
        <h2 style={{ fontSize: 28 }}>What&apos;s coming next</h2>
        <div className="stack" style={{ marginTop: 20 }}>
          {[
            {
              tag: "NEXT",
              title: "Traditional Bank + Blockchain Wallet Interoperability",
              desc: "Use your traditional bank account or debit/virtual card mutually alongside your blockchain wallet — transfer directly from your bank, pay into live rooms, split group bills from either rail, and settle host payouts straight to a bank account or CKB wallet.",
            },
            {
              tag: "PLANNED",
              title: "Fiber UDT Stablecoin Streaming (USDI)",
              desc: "Stream dollar-pegged stablecoins over Nervos Fiber channels for zero price volatility on every 5-second split.",
            },
            {
              tag: "PLANNED",
              title: "Browser / WASM Fiber Light Nodes & Self-Custodial LSPs",
              desc: "Run lightweight non-custodial Fiber channels directly inside the browser with instant LSP liquidity.",
            },
            {
              tag: "PLANNED",
              title: "Weighted Splits, AI Agent Wallets & Embeddable SDK",
              desc: "Per-token AI billing, autonomous agent wallets, and a 5-line drop-in LiveSplit widget for any SaaS or AI app.",
            },
          ].map((item) => (
            <div key={item.title} className="card">
              <div className="bar" style={{ justifyContent: "space-between", marginBottom: 6 }}>
                <h3 style={{ margin: 0, fontSize: 17 }}>{item.title}</h3>
                <span className={`badge ${item.tag === "NEXT" ? "blue" : ""}`}>
                  {item.tag}
                </span>
              </div>
              <p className="mut" style={{ margin: 0, fontSize: 14 }}>
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="bar">
        <Link href="/create" className="pill blue">
          Create a room
        </Link>
        <Link href="/proof" className="pill grey">
          Verify a payment
        </Link>
      </div>
    </main>
  );
}
