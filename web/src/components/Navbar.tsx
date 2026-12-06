"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sun, Moon, Wallet, ArrowUpRight } from "lucide-react";
import {
  AEVUM_NETWORK,
  connectWallet,
  getSavedWalletSession,
  shortAddr,
  switchOrAddAevumNetwork,
  WALLET_SYNC_EVENT,
  type ConnectedWalletSession,
} from "@/lib/aevum";
import { api, type LiveChainTelemetry } from "@/lib/api";
import { AegisLogo } from "./AegisLogo";

interface NavbarProps {
  darkMode: boolean;
  onToggleTheme: () => void;
  sessionRevoked?: boolean;
}

export function Navbar({ darkMode, onToggleTheme, sessionRevoked = false }: NavbarProps) {
  const pathname = usePathname();
  const [walletAddr, setWalletAddr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<LiveChainTelemetry | null>(null);

  useEffect(() => {
    let mounted = true;
    const saved = getSavedWalletSession();
    if (saved) setWalletAddr(saved.address);

    const onWalletSync = (e: Event) => {
      const next = (e as CustomEvent<ConnectedWalletSession | null>).detail;
      setWalletAddr(next?.address || null);
    };
    window.addEventListener(WALLET_SYNC_EVENT, onWalletSync);

    api
      .getLiveTelemetry()
      .then((t) => {
        if (mounted) setTelemetry(t);
      })
      .catch(() => {});
    return () => {
      mounted = false;
      window.removeEventListener(WALLET_SYNC_EVENT, onWalletSync);
    };
  }, []);

  async function handleConnect() {
    setNotice(null);
    if (walletAddr) {
      navigator.clipboard?.writeText(walletAddr);
      setNotice(`Copied connected wallet address: ${walletAddr}`);
      setTimeout(() => setNotice(null), 2600);
      return;
    }
    try {
      const res = await connectWallet();
      setWalletAddr(res.address);
      if (res.mode === "browser" && res.chainId !== AEVUM_NETWORK.chainIdDec) {
        await switchOrAddAevumNetwork();
      } else if (res.mode === "embedded") {
        setNotice(`Connected built-in demo wallet (${shortAddr(res.address)}) — no browser extension required.`);
        setTimeout(() => setNotice(null), 3500);
      }
    } catch (e: unknown) {
      setNotice((e as Error).message);
    }
  }

  const links = [
    { href: "/", label: "Home" },
    { href: "/app", label: "Dashboard" },
    { href: "/pay/acme-cloud", label: "Payment Link" },
    { href: "/docs", label: "How It Works" },
  ];

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md"
      style={{
        backgroundColor: darkMode ? "rgba(20, 20, 18, 0.9)" : "rgba(250, 248, 243, 0.92)",
        borderColor: "var(--border-hairline)",
      }}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-7">
          <Link href="/" className="flex items-center gap-2.5">
            <AegisLogo size={30} inverted={darkMode} />
            <span className="font-display text-[16px] font-bold tracking-tight">AegisPay</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {links.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href ||
                    (item.href.startsWith("/pay") && pathname?.startsWith("/pay"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-colors"
                  style={{
                    backgroundColor: active ? "var(--bg-subtle)" : "transparent",
                    color: active ? "var(--text-primary)" : "var(--text-muted)",
                  }}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {sessionRevoked && (
            <span className="pill-err">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "var(--status-err-dot)" }} />
              Auto-Pay Paused
            </span>
          )}

          <span
            className="hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium lg:inline-flex"
            style={{
              borderColor: "var(--border-hairline)",
              color: "var(--text-secondary)",
              backgroundColor: "var(--bg-subtle)",
            }}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{
                backgroundColor:
                  telemetry?.rpcReachable === false
                    ? "var(--status-warn-dot)"
                    : "var(--status-ok-dot)",
              }}
            />
            <span>Network Online</span>
          </span>

          <a
            href={AEVUM_NETWORK.faucetUrl}
            target="_blank"
            rel="noreferrer"
            className="btn-outline hidden items-center gap-1 px-3 py-1.5 text-xs sm:inline-flex"
          >
            Get Test Dollars <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
          </a>

          <button
            onClick={handleConnect}
            className="btn-ink inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer"
          >
            <Wallet className="h-3.5 w-3.5" />
            <span>{walletAddr ? shortAddr(walletAddr) : "Connect Wallet"}</span>
          </button>

          <button
            onClick={onToggleTheme}
            className="btn-outline inline-flex h-8 w-8 items-center justify-center cursor-pointer"
            aria-label="Toggle appearance"
            title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
          >
            {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Mobile Route Strip */}
      <div
        className="flex items-center gap-1 overflow-x-auto border-t px-4 py-2 md:hidden"
        style={{ borderColor: "var(--border-hairline)", backgroundColor: "var(--bg-surface)" }}
      >
        {links.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href ||
                (item.href.startsWith("/pay") && pathname?.startsWith("/pay"));
          return (
            <Link
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-md px-3 py-1 text-xs font-semibold"
              style={{
                backgroundColor: active ? "var(--bg-subtle)" : "transparent",
                color: active ? "var(--text-primary)" : "var(--text-muted)",
              }}
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      {notice && (
        <div
          className="border-t px-4 py-2 text-center text-xs"
          style={{
            backgroundColor: "var(--status-warn-bg)",
            borderColor: "var(--status-warn-border)",
            color: "var(--status-warn-text)",
          }}
        >
          {notice}
        </div>
      )}
    </header>
  );
}
