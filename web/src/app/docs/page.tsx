"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Clock,
  Eye,
  FileText,
  HelpCircle,
  Lock,
  Power,
  Shield,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";

const GLOSSARY = [
  {
    term: "tUSD8 (Test Digital Dollars)",
    meaning:
      "A stablecoin worth $1.00 on QDay's test network. Unlike Bitcoin or ETH whose prices bounce up and down, 1 tUSD8 always represents $1.",
  },
  {
    term: "tQDAY (Gas Fee)",
    meaning:
      "A tiny road toll (usually less than $0.01) the blockchain charges whenever money moves. Our Operator pays this for you when claiming private money.",
  },
  {
    term: "PolicyVault (Smart Contract Vault)",
    meaning:
      "A digital bank vault whose rules are locked into code on the blockchain. Even if someone tricks the AI, the vault refuses to break your spending rules.",
  },
  {
    term: "Stealth Locker (One-Time Address)",
    meaning:
      "A brand-new, unnamed secret locker created just for one payment. Nobody — not even the person who paid you — can see your main wallet or your savings.",
  },
  {
    term: "Operator / Relayer",
    meaning:
      "Our lightweight delivery server that pays the tiny gas toll for you so you can claim your private money in 1 click without exposing your main wallet.",
  },
  {
    term: "x402 Protocol",
    meaning:
      "An open internet standard (started by Coinbase) where a vendor's server asks for payment using HTTP 402, the AI signs a one-time receipt, and our vault settles it safely.",
  },
];

const SECTIONS = [
  { id: "basics", label: "1. What We Do" },
  { id: "glossary", label: "2. Crypto Words (Simple)" },
  { id: "topbar", label: "3. Top Bar & Cards" },
  { id: "copilot", label: "4. AI Copilot & x402" },
  { id: "vault", label: "5. Vault & Kill Switch" },
  { id: "queue", label: "6. Approval Queue & Pay Links" },
  { id: "stealth", label: "7. Private Stealth & Auditor" },
  { id: "audit", label: "8. Audit Trail" },
];

export default function DocsPage() {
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
    <div className="min-h-screen pb-16">
      <Navbar darkMode={darkMode} onToggleTheme={toggleTheme} sessionRevoked={false} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {/* Back link + Hero */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/app"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold underline"
          >
            <ArrowLeft className="h-4 w-4" /> Open Live Dashboard
          </Link>
          <span
            className="rounded-full border border-black px-3 py-1 text-[11px] font-black uppercase"
            style={{ backgroundColor: "var(--bg-accent)", color: "#09090b" }}
          >
            Beginner-Friendly Visual Guide
          </span>
        </div>

        <section className="aegis-card mb-8 p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-black"
              style={{ backgroundColor: "var(--bg-accent)", color: "#09090b" }}
            >
              <BookOpen className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
                AegisPay Documentation &amp; Visual Guide
              </h1>
              <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                New to crypto? No problem. Every button, card, and feature explained in plain English.
              </p>
            </div>
          </div>

          {/* Quick Jump Pills */}
          <div className="mt-6 flex flex-wrap gap-2">
            {SECTIONS.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-80"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {s.label}
              </a>
            ))}
          </div>
        </section>

        {/* 1. What We Do */}
        <section id="basics" className="aegis-card mb-8 space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-xl font-black">
            <Sparkles className="h-5 w-5" />
            1. What Does AegisPay Do? (In 30 Seconds)
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            AegisPay solves two huge problems in digital dollar (stablecoin) payments:
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div
              className="rounded-xl border p-4"
              style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
            >
              <p className="text-sm font-extrabold">For Businesses (Safe AI Automation)</p>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                Normally, giving an AI assistant your wallet key is dangerous — if a scammer tricks it, your money is gone. AegisPay locks strict spending limits, verified-vendor checks, and a 1-click Kill Switch directly onto the blockchain.
              </p>
            </div>
            <div
              className="rounded-xl border p-4"
              style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
            >
              <p className="text-sm font-extrabold">For Freelancers &amp; Users (Total Privacy)</p>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                Normally, anyone who pays you in crypto can see your entire wallet balance and payment history. AegisPay sends your money into a hidden 1-time locker and lets you claim it with zero gas fees — keeping your real wallet 100% private.
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <img
              src="/docs/overview-flow.svg"
              alt="How AegisPay works in 3 simple steps"
              className="w-full"
            />
          </div>
        </section>

        {/* 2. Simple Crypto Glossary */}
        <section id="glossary" className="aegis-card mb-8 space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-xl font-black">
            <HelpCircle className="h-5 w-5" />
            2. Simple Crypto Words (No Jargon)
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {GLOSSARY.map((item) => (
              <div
                key={item.term}
                className="rounded-xl border p-4"
                style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
              >
                <p className="text-sm font-extrabold">{item.term}</p>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                  {item.meaning}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Top Bar & Dashboard Cards */}
        <section id="topbar" className="aegis-card mb-8 space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-xl font-black">
            <ShieldCheck className="h-5 w-5" />
            3. Top Bar Buttons &amp; Summary Cards Explained
          </h2>
          <div className="overflow-hidden rounded-2xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <img
              src="/docs/navbar-kpis.svg"
              alt="Visual guide to Top Bar buttons and Summary Cards"
              className="w-full"
            />
          </div>
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-xl border p-3.5" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}>
              <p className="font-extrabold">1. Status Pill (Armed / Kill Switch)</p>
              <p className="mt-1" style={{ color: "var(--text-muted)" }}>
                Green means the AI is allowed to pay small bills under your rules. Red means you hit the Kill Switch and AI access is blocked.
              </p>
            </div>
            <div className="rounded-xl border p-3.5" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}>
              <p className="font-extrabold">2. Aevum (44005) &amp; + tUSD8</p>
              <p className="mt-1" style={{ color: "var(--text-muted)" }}>
                1-click shortcuts that automatically configure MetaMask or Rabby for the QDay Aevum test network and show your tUSD8 dollar balance.
              </p>
            </div>
            <div className="rounded-xl border p-3.5" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}>
              <p className="font-extrabold">3. Faucet Button</p>
              <p className="mt-1" style={{ color: "var(--text-muted)" }}>
                Opens QDay’s official page where you can claim free test coins (tQDAY and tUSD8) to try everything without spending real money.
              </p>
            </div>
            <div className="rounded-xl border p-3.5" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}>
              <p className="font-extrabold">4 &amp; 5. Connect Wallet &amp; Theme Toggle</p>
              <p className="mt-1" style={{ color: "var(--text-muted)" }}>
                Connect your browser wallet, or click the Sun/Moon icon to switch between Obsidian Neon Dark mode and Solar Yellow Light mode.
              </p>
            </div>
          </div>
        </section>

        {/* 4. Tab 1 & 2: Send Privately & Autonomous AI Auto-Pilot */}
        <section id="copilot" className="aegis-card mb-8 space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-xl font-black">
            <Bot className="h-5 w-5" />
            4. Send Privately vs. Autonomous AI Auto-Pilot (x402)
          </h2>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            <strong>Why use AI Auto-Pilot instead of paying manually?</strong> You don&apos;t have to sit there typing prompts! Real agentic payments work <strong>hands-free</strong>: when vendor bills arrive (via email/APIs) or a scheduled recurring bill triggers every few seconds/months, your AI pays safe bills automatically while your Vault blocks big bills and scams. And whenever <em>you</em> want to pay someone yourself without AI, use <strong>1. Send Privately</strong>.
          </p>
          <div className="overflow-hidden rounded-2xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <img
              src="/docs/copilot-x402.svg"
              alt="AI Auto-Pilot 3 scenarios and x402 protocol steps"
              className="w-full"
            />
          </div>
          <ul className="space-y-2 text-xs" style={{ color: "var(--text-secondary)" }}>
            <li>
              <strong>1. Send Privately (Human Mode):</strong> Pick a verified vendor, enter an amount, and click Send — money lands in a brand-new 1-time secret locker with $0 fee.
            </li>
            <li>
              <strong>2. Hands-Free Incoming Bill Auto-Pilot:</strong> Click <strong>Start Auto-Pilot</strong> and watch 3 incoming bills arrive automatically every 4 seconds ($35 auto-paid, $120 paused for approval, $500 hacker scam blocked on-chain!).
            </li>
            <li>
              <strong>3. Scheduled Auto-Pay Timer:</strong> Set a repeating rule (e.g., pay <code>@acme-cloud</code> $10 every 6 seconds) — runs automatically until you pause it, hit your budget cap, or press the <strong>Kill Switch</strong>.
            </li>
          </ul>
        </section>

        {/* 5. Tab 2: Vault & Kill Switch */}
        <section id="vault" className="aegis-card mb-8 space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-xl font-black">
            <Shield className="h-5 w-5" />
            5. Tab 2 — Vault Guardrails &amp; 1-Click Kill Switch
          </h2>
          <div className="overflow-hidden rounded-2xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <img
              src="/docs/vault-killswitch.svg"
              alt="Vault Guardrails and Emergency Kill Switch"
              className="w-full"
            />
          </div>
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-xl border p-3.5" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}>
              <p className="font-extrabold">Save On-Chain Policy Guardrails</p>
              <p className="mt-1" style={{ color: "var(--text-muted)" }}>
                Adjust the max per-bill limit, total budget, expiry hours, and Confirmation of Payee toggle anytime. The AI can never edit these rules itself.
              </p>
            </div>
            <div className="rounded-xl border p-3.5" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}>
              <p className="flex items-center gap-1.5 font-extrabold text-rose-400">
                <Power className="h-3.5 w-3.5" /> REVOKE AI SESSION IMMEDIATELY
              </p>
              <p className="mt-1" style={{ color: "var(--text-muted)" }}>
                Your emergency stop button. One click permanently cancels the AI’s key so zero money can move until you issue a brand-new session.
              </p>
            </div>
          </div>
        </section>

        {/* 6. Tab 3: Approval Queue & Shareable Pay Links */}
        <section id="queue" className="aegis-card mb-8 space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-xl font-black">
            <Clock className="h-5 w-5" />
            6. Tab 3 — Human Approval Queue &amp; Shareable Pay Links
          </h2>
          <div className="overflow-hidden rounded-2xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <img
              src="/docs/queue-paylink.svg"
              alt="Human Approval Queue and Shareable Private Pay Link QR"
              className="w-full"
            />
          </div>
          <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
            Big bills wait in the <strong>Approval Queue</strong> until you click <strong>Approve &amp; Pay Privately</strong> or <strong>Reject</strong>. Meanwhile, every verified vendor gets a shareable Pay Link (like{" "}
            <Link href="/pay/acme-cloud" className="font-mono font-bold underline">
              /pay/acme-cloud
            </Link>
            ) and QR code so clients can pay them privately in 1 click.
          </p>
        </section>

        {/* 7. Tab 4: Private Stealth Inbox & Auditor View Key */}
        <section id="stealth" className="aegis-card mb-8 space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-xl font-black">
            <Lock className="h-5 w-5" />
            7. Tab 4 — Private Stealth Lockers, Operator &amp; Auditor View Key
          </h2>
          <div className="overflow-hidden rounded-2xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <img
              src="/docs/stealth-operator.svg"
              alt="Private Stealth Inbox, Operator Gasless Claim, and Read-Only Auditor View Key"
              className="w-full"
            />
          </div>
          <div className="grid gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl border p-3.5" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}>
              <p className="font-extrabold">Register Verified Payee</p>
              <p className="mt-1" style={{ color: "var(--text-muted)" }}>
                Creates a verified vendor handle (Confirmation of Payee) and generates their Spending + Viewing stealth keys.
              </p>
            </div>
            <div className="rounded-xl border p-3.5" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}>
              <p className="font-extrabold">Scan Lockers &amp; Claim Gasless</p>
              <p className="mt-1" style={{ color: "var(--text-muted)" }}>
                Finds hidden payments sent to you, then uses our Rust Operator to pay the gas toll and sweep tUSD8 to your destination wallet privately.
              </p>
            </div>
            <div className="rounded-xl border p-3.5" style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}>
              <p className="flex items-center gap-1.5 font-extrabold">
                <Eye className="h-3.5 w-3.5" /> Read-Only Auditor Mode
              </p>
              <p className="mt-1" style={{ color: "var(--text-muted)" }}>
                Let your accountant verify every private payment for taxes using a View Key that can <strong>only see</strong> — never spend.
              </p>
            </div>
          </div>
        </section>

        {/* 8. Tab 5: Audit Trail */}
        <section id="audit" className="aegis-card space-y-3 p-6">
          <h2 className="flex items-center gap-2 text-xl font-black">
            <FileText className="h-5 w-5" />
            8. Tab 5 — Verifiable On-Chain Audit Trail
          </h2>
          <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
            Every action — auto-paid stealth bills, queued approvals, blocked prompt-injection attacks, Kill Switch revocations, and gasless claims — is recorded chronologically with direct links to inspect on the QDay Aevum Block Explorer.
          </p>
          <div className="pt-2">
            <Link href="/app" className="aegis-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs">
              Try It Live on the Dashboard →
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
