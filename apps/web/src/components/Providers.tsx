"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { ccc } from "@ckb-ccc/connector-react";
import type { WalletMode } from "@livesplit/shared";
import { api } from "@/lib/api";

interface WalletContextValue {
  walletMode: WalletMode;
  setWalletMode: (mode: WalletMode) => void;
  ckbAddress: string | null;
  walletName: string | null;
  isConnected: boolean;
  signer: ccc.Signer | null;
  balanceShannons: number;
  onChainBalanceShannons: number | null;
  refreshBalance: () => Promise<void>;
  byonRpcUrl: string;
  setByonRpcUrl: (url: string) => void;
  openCccModal: () => void;
  disconnectWallet: () => Promise<void>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

const SSR_FALLBACK_WALLET: WalletContextValue = {
  walletMode: "guest_pool",
  setWalletMode: () => {},
  ckbAddress: null,
  walletName: null,
  isConnected: false,
  signer: null,
  balanceShannons: 0,
  onChainBalanceShannons: null,
  refreshBalance: async () => {},
  byonRpcUrl: "",
  setByonRpcUrl: () => {},
  openCccModal: () => {},
  disconnectWallet: async () => {},
};

function WalletStateBridge({ children }: { children: React.ReactNode }) {
  const { wallet, open, disconnect, signerInfo } = ccc.useCcc();
  const [walletMode, setWalletMode] = useState<WalletMode>("guest_pool");
  const [ckbAddress, setCkbAddress] = useState<string | null>(null);
  const [balanceShannons, setBalanceShannons] = useState<number>(0);
  const [onChainBalanceShannons, setOnChainBalanceShannons] = useState<
    number | null
  >(null);
  const [byonRpcUrl, setByonRpcUrl] = useState<string>("");

  const refreshBalance = useCallback(async () => {
    if (!ckbAddress) {
      setBalanceShannons(0);
    } else {
      try {
        const res = await api.getWalletBalance(ckbAddress);
        setBalanceShannons(res.balance.availableShannons);
      } catch {
        // Keep previous balance on transient network errors
      }
    }

    if (!signerInfo?.signer) {
      setOnChainBalanceShannons(null);
    } else {
      try {
        const raw = await signerInfo.signer.getBalance();
        setOnChainBalanceShannons(Number(raw));
      } catch {
        // Keep previous on-chain balance on transient RPC errors
      }
    }
  }, [ckbAddress, signerInfo]);

  useEffect(() => {
    void refreshBalance();
  }, [refreshBalance]);

  useEffect(() => {
    let active = true;
    async function resolveAddress() {
      if (!signerInfo?.signer) {
        if (active) {
          setCkbAddress(null);
          setOnChainBalanceShannons(null);
          setWalletMode((prev) => (prev === "ccc_bridge" ? "guest_pool" : prev));
        }
        return;
      }
      try {
        const addr = await signerInfo.signer.getRecommendedAddress();
        if (active) {
          setCkbAddress(addr);
          setWalletMode("ccc_bridge");
        }
      } catch {
        if (active) setCkbAddress(null);
      }
    }
    void resolveAddress();
    return () => {
      active = false;
    };
  }, [signerInfo]);

  const openCccModal = useCallback(() => {
    open();
  }, [open]);

  const disconnectWallet = useCallback(async () => {
    await disconnect();
    setCkbAddress(null);
    setBalanceShannons(0);
    setOnChainBalanceShannons(null);
    setWalletMode("guest_pool");
  }, [disconnect]);

  const value = useMemo<WalletContextValue>(
    () => ({
      walletMode,
      setWalletMode,
      ckbAddress,
      walletName: wallet?.name ?? null,
      isConnected: Boolean(wallet && ckbAddress),
      signer: signerInfo?.signer ?? null,
      balanceShannons,
      onChainBalanceShannons,
      refreshBalance,
      byonRpcUrl,
      setByonRpcUrl,
      openCccModal,
      disconnectWallet,
    }),
    [
      walletMode,
      ckbAddress,
      wallet,
      signerInfo,
      balanceShannons,
      onChainBalanceShannons,
      refreshBalance,
      byonRpcUrl,
      openCccModal,
      disconnectWallet,
    ]
  );

  return (
    <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
  );
}

function ClientCccProvider({ children }: { children: React.ReactNode }) {
  const defaultClient = useMemo(() => new ccc.ClientPublicTestnet(), []);

  return (
    <ccc.Provider name="LiveSplit" defaultClient={defaultClient}>
      <WalletStateBridge>{children}</WalletStateBridge>
    </ccc.Provider>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <WalletContext.Provider value={SSR_FALLBACK_WALLET}>
        {children}
      </WalletContext.Provider>
    );
  }

  return <ClientCccProvider>{children}</ClientCccProvider>;
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error("useWallet must be used inside <Providers>");
  }
  return ctx;
}
