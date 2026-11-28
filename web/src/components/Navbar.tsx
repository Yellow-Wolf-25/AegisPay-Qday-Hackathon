"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield, Sun, Moon, Wallet, BookOpen, LayoutDashboard, Home } from "lucide-react";
import { connectWallet, shortAddr } from "@/lib/aevum";

interface NavbarProps {
  darkMode: boolean;
  onToggleTheme: () => void;
  sessionRevoked: boolean;
}

export function Navbar({ darkMode, onToggleTheme, sessionRevoked }: NavbarProps) {
  const pathname = usePathname();
  const [walletAddr, setWalletAddr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleConnect() {
    setNotice(null);
    try {
      const res = await connectWallet();
      setWalletAddr(res.address);
    } catch (e: unknown) {
      setNotice((e as Error).message);
    }
  }

  const navItems = [
    { href: "/", label: "Home", icon: Home },
    { href: "/app", label: "App", icon: LayoutDashboard },
    { href: "/docs", label: "Guide", icon: BookOpen },
  ];

  return (
    <header
      className="sticky top-0 z-40 border-b-[1.5px] backdrop-blur-md"
      style={{
        backgroundColor: "color-mix(in srgb, var(--bg-page) 92%, transparent)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 hover:opacity-90">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-xl border-[1.5px] border-black font-black"
            style={{ backgroundColor: "var(--bg-accent)", color: "#09090b" }}
          >
            <Shield className="h-5 w-5 stroke-[2.5]" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-lg font-black tracking-tight">AegisPay</span>
            {sessionRevoked && (
              <span className="rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                AI STOPPED
              </span>
            )}
          </div>
        </Link>

        {/* Clean 3-Link Center Navigation */}
        <nav className="flex items-center gap-1 rounded-xl border p-1" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}>
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition"
                style={{
                  backgroundColor: active ? "var(--bg-accent)" : "transparent",
                  color: active ? "#09090b" : "var(--text-primary)",
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleConnect}
            className="aegis-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs cursor-pointer"
          >
            <Wallet className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {walletAddr ? shortAddr(walletAddr) : "Connect Wallet"}
            </span>
          </button>

          <button
            onClick={onToggleTheme}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border transition hover:opacity-85 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            aria-label="Toggle Dark and Light Mode"
            title={darkMode ? "Switch to Yellow Light Mode" : "Switch to Black Dark Mode"}
          >
            {darkMode ? (
              <Sun className="h-4 w-4 text-[#e5ff00]" />
            ) : (
              <Moon className="h-4 w-4 text-black" />
            )}
          </button>
        </div>
      </div>

      {notice && (
        <div
          className="border-t px-4 py-1.5 text-center text-xs font-medium"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          {notice}
        </div>
      )}
    </header>
  );
}
