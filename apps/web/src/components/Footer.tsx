"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { api, type ClusterHealthResponse } from "@/lib/api";

export function Footer() {
  const [health, setHealth] = useState<ClusterHealthResponse | null>(null);

  useEffect(() => {
    let active = true;
    void api
      .health()
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {
        if (active) setHealth(null);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <footer>
      <div className="wrap">
        <div className="fgrid">
          <div>
            <span className="ok-dot">
              {health?.ok
                ? "● All systems operational"
                : "● Connecting to network…"}
            </span>
            <p className="mut" style={{ marginTop: 8 }}>
              Split anything. Pay only while you&apos;re in.
            </p>
          </div>
          <div>
            <b>Rooms</b>
            <Link href="/create?mode=shared_ai">Shared AI room</Link>
            <Link href="/create?mode=universal">Live session</Link>
            <Link href="/create?mode=instant_split">Bill split</Link>
          </div>
          <div>
            <b>Trust</b>
            <Link href="/proof">Verify a payment</Link>
            <Link href="/history">History</Link>
          </div>
          <div>
            <b>Learn</b>
            <Link href="/docs">Docs</Link>
            <Link href="/docs#faq">Questions</Link>
          </div>
        </div>
        <p className="disc">
          Live—Split · Powered by the Nervos Fiber Network · Testnet payments
          only
        </p>
      </div>
    </footer>
  );
}
