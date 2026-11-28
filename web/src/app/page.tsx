"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Eye,
  Lock,
  Power,
  Shield,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";

export default function HomePage() {
  const [darkMode, setDarkMode] = useState(true);

  const toggleTheme = () => {
    setDarkMode((prev) => {
      const next = !prev;
      if (typeof document !== "undefined") {
        document.documentElement.classList.toggle("dark", next);
      }
      return next;
    });
  };

  return (
    <div className="min-h-screen">
      <Navbar darkMode={darkMode} onToggleTheme={toggleTheme} sessionRevoked={false} />

      <main className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6">
        {/* HERO SECTION */}
        <section className="aegis-card relative overflow-hidden p-7 sm:p-12">
          <div className="max-w-3xl space-y-5">
            <div className="inline-flex flex-wrap items-center gap-2">
              <span
                className="rounded-full border border-black px-3 py-1 text-xs font-black uppercase tracking-wider"
                style={{ backgroundColor: "var(--bg-accent)", color: "#09090b" }}
              >
                Built for QDay Aevum (44005)
              </span>
              <span
                className="rounded-full border px-3 py-1 text-xs font-bold"
                style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
              >
                Coinbase x402 + ERC-5564 Stealth + Rust Operator
              </span>
            </div>

            <h1 className="text-3xl font-black tracking-tight sm:text-5xl">
              Let AI Pay Your Bills{" "}
              <span
                className="inline-block rounded-lg px-2 py-0.5"
                style={{ backgroundColor: "var(--bg-accent)", color: "#09090b" }}
              >
                Safely
              </span>
              . Get Paid{" "}
              <span
                className="inline-block rounded-lg px-2 py-0.5"
                style={{ backgroundColor: "var(--bg-accent)", color: "#09090b" }}
              >
                Privately
              </span>
              .
            </h1>

            <p className="text-base leading-relaxed sm:text-lg" style={{ color: "var(--text-secondary)" }}>
              <strong>AegisPay</strong> is a guardrailed stablecoin (<code>tUSD8</code>) vault for businesses
              and a private stealth inbox for freelancers. Set unbreakable spending caps &amp; a 1-click Kill
              Switch on-chain — while receivers claim funds to hidden one-time lockers with{" "}
              <strong>$0 operator fee</strong>.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/app"
                className="aegis-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm"
              >
                Launch Live Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 rounded-xl border-[1.5px] px-5 py-3.5 text-sm font-extrabold transition hover:opacity-85"
                style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
              >
                <BookOpen className="h-4 w-4" />
                Read Beginner Docs &amp; Visual Guide
              </Link>
              <Link
                href="/pay/acme-cloud"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold underline"
                style={{ color: "var(--text-muted)" }}
              >
                Try Shareable Pay Link (/pay/acme-cloud)
              </Link>
            </div>
          </div>
        </section>

        {/* TWO-SIDED VALUE PROPS */}
        <section className="mt-8 grid gap-6 md:grid-cols-2">
          <div className="aegis-card p-6">
            <div className="mb-3 flex items-center gap-2.5">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-black"
                style={{ backgroundColor: "var(--bg-accent)", color: "#09090b" }}
              >
                <Bot className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-black">For Businesses &amp; DAOs</h2>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
              Automate routine invoices without ever handing an AI your main treasury key.
            </p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>
                  <strong>On-Chain Spend Caps:</strong> Auto-pay up to your limit (e.g. 50 tUSD8); bigger bills pause in your Human Approval Queue.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>
                  <strong>Prompt-Injection Defense + CoP:</strong> Fake invoices &amp; unverified addresses are blocked at the EVM level before funds move.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Power className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                <span>
                  <strong>1-Click Kill Switch:</strong> Instantly revoke the AI’s session key on-chain anytime.
                </span>
              </li>
            </ul>
          </div>

          <div className="aegis-card p-6">
            <div className="mb-3 flex items-center gap-2.5">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-black"
                style={{ backgroundColor: "var(--bg-accent)", color: "#09090b" }}
              >
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-black">For Freelancers &amp; Receivers</h2>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
              Stop leaking your net worth, savings, and client list every time someone pays you.
            </p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li className="flex items-start gap-2">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#e5ff00]" />
                <span>
                  <strong>One-Time Stealth Lockers:</strong> Every payout arrives at a fresh hidden address unrelated to your main wallet.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Zap className="mt-0.5 h-4 w-4 shrink-0 text-[#e5ff00]" />
                <span>
                  <strong>Gasless Operator Claim:</strong> Our Rust Operator pays the tiny gas toll so you never link your main wallet by funding gas.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Eye className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>
                  <strong>Compliant Privacy (No Mixer Bans):</strong> Unmixed clean transfers + Read-Only View Keys for your accountant.
                </span>
              </li>
            </ul>
          </div>
        </section>

        {/* TRANSPARENT FEE BREAKDOWN */}
        <section className="aegis-card mt-8 p-6 sm:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-black">100% Transparent Fee Breakdown</h2>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Why AegisPay is dramatically cheaper than 3rd-party privacy pools (0.3%–1%) and traditional wires (3%–7%).
              </p>
            </div>
            <span
              className="rounded-full border border-black px-3 py-1 text-xs font-black"
              style={{ backgroundColor: "var(--bg-accent)", color: "#09090b" }}
            >
              Testnet: $0 / 0% Everywhere
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
                  <th className="py-3 pr-4 font-bold">Action / Feature</th>
                  <th className="py-3 pr-4 font-bold">Aevum Testnet (Now)</th>
                  <th className="py-3 pr-4 font-bold">Mainnet (Future)</th>
                  <th className="py-3 font-bold">Why</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                <tr>
                  <td className="py-3 pr-4 font-bold">x402 Protocol &amp; Vault Guardrails</td>
                  <td className="py-3 pr-4 font-mono font-black text-emerald-500">$0 (0%)</td>
                  <td className="py-3 pr-4 font-mono font-bold">$0 / tx (SaaS plan)</td>
                  <td className="py-3" style={{ color: "var(--text-muted)" }}>
                    x402 is open-source; businesses pay a flat monthly plan, never a % tax.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-bold">Private Stealth Claim (Operator Relayer)</td>
                  <td className="py-3 pr-4 font-mono font-black text-emerald-500">$0 (0%)</td>
                  <td className="py-3 pr-4 font-mono font-bold">$0.25–$0.50 flat (or $0)</td>
                  <td className="py-3" style={{ color: "var(--text-muted)" }}>
                    We run our own lean Rust Operator (~$0.005 L2 gas cost), skipping 3rd-party fees.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-bold">Confirmation of Payee &amp; View Keys</td>
                  <td className="py-3 pr-4 font-mono font-black text-emerald-500">$0 (Free)</td>
                  <td className="py-3 pr-4 font-mono font-bold">$0 (Free)</td>
                  <td className="py-3" style={{ color: "var(--text-muted)" }}>
                    Safety and tax compliance are built-in for every user.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-bold">Blockchain Network Gas (tQDAY)</td>
                  <td className="py-3 pr-4 font-mono font-bold">Free via Faucet</td>
                  <td className="py-3 pr-4 font-mono font-bold">~$0.001–$0.01</td>
                  <td className="py-3" style={{ color: "var(--text-muted)" }}>
                    Paid to QDay/L2 validators (sponsored by Operator during stealth claims).
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* BOTTOM CTA */}
        <section
          className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border-[1.5px] border-black p-6 sm:flex-row"
          style={{ backgroundColor: "var(--bg-accent)", color: "#09090b" }}
        >
          <div>
            <h3 className="text-lg font-black">Ready to test all 3 security scenarios live?</h3>
            <p className="text-xs font-semibold opacity-80">
              Try Auto-Pay Stealth, Human Approval Queue, and live Prompt-Injection Blocking in 30 seconds.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/docs"
              className="rounded-xl border border-black bg-white px-4 py-2.5 text-xs font-black text-black"
            >
              Read Visual Docs
            </Link>
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 rounded-xl bg-black px-5 py-2.5 text-xs font-black text-[#e5ff00]"
            >
              Open Live Dashboard <Shield className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
