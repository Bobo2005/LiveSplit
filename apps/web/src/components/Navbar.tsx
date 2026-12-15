"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { formatCkb } from "@livesplit/shared";
import { api, type ClusterHealthResponse } from "@/lib/api";
import { useWallet } from "./Providers";
import { WalletBalanceModal } from "./WalletBalanceModal";

const NAV_LINKS = [
  { href: "/create", label: "Create" },
  { href: "/history", label: "History" },
  { href: "/proof", label: "Proof" },
  { href: "/docs", label: "Docs" },
];

export function Navbar() {
  const pathname = usePathname();
  const {
    isConnected,
    ckbAddress,
    walletName,
    balanceShannons,
    onChainBalanceShannons,
    openCccModal,
    disconnectWallet,
  } = useWallet();

  const [health, setHealth] = useState<ClusterHealthResponse | null>(null);
  const [balanceOpen, setBalanceOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await api.health();
        if (active) setHealth(res);
      } catch {
        if (active) setHealth(null);
      }
    }
    void load();
    const timer = setInterval(load, 10_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <header className="nav">
      <div className="wrap">
        <Link href="/" className="logo">
          Live—Split
          <small>Group payments, by the second</small>
        </Link>

        <nav className="links" aria-label="Primary">
          {NAV_LINKS.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? "on" : ""}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="bar">
          <span className="status">
            Network :{" "}
            <b>
              {health?.ok
                ? `Fiber testnet (${health.availableSlots}/${health.totalSlots})`
                : "Connecting…"}
            </b>
          </span>

          {isConnected && ckbAddress ? (
            <>
              <button
                type="button"
                className="pill grey sm"
                onClick={() => setBalanceOpen(true)}
                title={
                  onChainBalanceShannons !== null
                    ? `LiveSplit balance: ${formatCkb(balanceShannons)} · Wallet (Testnet): ${formatCkb(onChainBalanceShannons)} — click to top up or withdraw`
                    : "Top up or withdraw your LiveSplit balance"
                }
              >
                {walletName ?? "Wallet"} ·{" "}
                {formatCkb(
                  balanceShannons > 0 || onChainBalanceShannons === null
                    ? balanceShannons
                    : onChainBalanceShannons
                )}
              </button>
              <button
                type="button"
                className="pill sm"
                onClick={() => void disconnectWallet()}
                title="Disconnect wallet"
              >
                Disconnect
              </button>
            </>
          ) : (
            <button
              type="button"
              className="pill blue sm"
              onClick={openCccModal}
            >
              Connect wallet
            </button>
          )}
        </div>
      </div>

      <nav className="mob-links" aria-label="Mobile navigation">
        {NAV_LINKS.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={active ? "on" : ""}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <WalletBalanceModal
        open={balanceOpen}
        onClose={() => setBalanceOpen(false)}
      />
    </header>
  );
}
