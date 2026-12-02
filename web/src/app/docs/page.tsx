"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { useTheme } from "@/lib/theme";

const SIMPLE_TERMS = [
  {
    term: "Smart Vault",
    meaning:
      "Your company's protected digital account. It holds your funds and enforces your spending limits automatically.",
  },
  {
    term: "Auto-Pay Allowance",
    meaning:
      "A daily budget and per-bill limit (for example, $50 per bill) that lets your assistant pay small bills without being able to touch the rest of your balance.",
  },
  {
    term: "Approved Vendors",
    meaning:
      "Your trusted list of businesses and freelancers. Automatic payments can only go to people on this list.",
  },
  {
    term: "Private One-Time Account",
    meaning:
      "A fresh receiving account created for each individual payment so outsiders can never see your total balance or who else you pay.",
  },
  {
    term: "Free Withdrawal ($0 Fee)",
    meaning:
      "AegisPay covers the network fee behind the scenes so vendors can move received money to their main wallet for free.",
  },
  {
    term: "Accountant View Pass",
    meaning:
      "A read-only pass you can share with your bookkeeper or tax preparer so they can verify payments without being able to spend money.",
  },
];

const SECTIONS = [
  { id: "overview", label: "1. How It Works in 3 Steps" },
  { id: "terms", label: "2. Plain-English Guide" },
  { id: "autopay", label: "3. Safe Auto-Pay & Scam Blocking" },
  { id: "limits", label: "4. Spending Limits & Pause Switch" },
  { id: "approvals", label: "5. Approvals & Payment Links" },
  { id: "privacy", label: "6. Private Payouts & Tax Records" },
];

export default function DocsPage() {
  const { darkMode, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen pb-24">
      <Navbar darkMode={darkMode} onToggleTheme={toggleTheme} />

      <div className="mx-auto grid max-w-7xl gap-10 px-4 pt-10 sm:px-6 lg:grid-cols-12 lg:pt-14">
        <aside className="hidden lg:col-span-3 lg:block">
          <div className="aegis-surface sticky top-24 space-y-1 p-4">
            <p
              className="px-2.5 pb-2 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              How It Works
            </p>
            {SECTIONS.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="block rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors hover:bg-stone-100 dark:hover:bg-stone-800"
                style={{ color: "var(--text-secondary)" }}
              >
                {s.label}
              </a>
            ))}
            <div className="border-t pt-4 mt-3 px-2" style={{ borderColor: "var(--border-hairline)" }}>
              <Link
                href="/app"
                className="btn-ink flex w-full items-center justify-center gap-1.5 py-2 text-xs"
              >
                Open Dashboard <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </aside>

        <main className="space-y-12 lg:col-span-9">
          <div className="aegis-surface p-6 sm:p-8">
            <span className="pill-gold">Simple User Guide</span>
            <h1 className="font-display mt-3 text-3xl font-bold sm:text-4xl">
              How AegisPay Works (In Plain English)
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              No complicated finance or crypto jargon—here is how AegisPay helps your team automate everyday bills while keeping your balance and vendor payouts private.
            </p>
          </div>

          <section id="overview" className="space-y-4">
            <h2 className="font-display text-xl font-bold">1. The 3-Step Flow</h2>
            <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              First, you set a simple spending limit (like $50 per bill) and approve the vendors you trust. Next, whenever a bill arrives, AegisPay pays it automatically if it&apos;s within your rules, holds it for your approval if it&apos;s larger, and blocks anything suspicious. Finally, every payout lands in a private one-time account that the vendor can withdraw from for $0.
            </p>
            <div className="aegis-surface overflow-hidden p-3">
              <img src="/docs/overview-flow.svg" alt="How AegisPay works in 3 simple steps" className="w-full rounded" />
            </div>
          </section>

          <section id="terms" className="space-y-4">
            <h2 className="font-display text-xl font-bold">2. Plain-English Guide</h2>
            <div className="aegis-surface overflow-hidden">
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Feature</th>
                    <th>What It Means for You</th>
                  </tr>
                </thead>
                <tbody>
                  {SIMPLE_TERMS.map((item) => (
                    <tr key={item.term}>
                      <td className="text-xs font-bold whitespace-nowrap">{item.term}</td>
                      <td className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                        {item.meaning}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section id="autopay" className="space-y-4">
            <h2 className="font-display text-xl font-bold">3. Safe Auto-Pay &amp; Scam Protection</h2>
            <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              Even if someone sends a fake invoice with hidden instructions trying to trick your AI assistant, your Smart Vault double-checks your rules before a single dollar can move. Unknown senders and over-budget requests are stopped automatically.
            </p>
            <div className="aegis-surface overflow-hidden p-3">
              <img src="/docs/copilot-x402.svg" alt="Automatic bill check and scam blocking" className="w-full rounded" />
            </div>
          </section>

          <section id="limits" className="space-y-4">
            <h2 className="font-display text-xl font-bold">4. Spending Limits &amp; Instant Pause Switch</h2>
            <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              Your assistant never gets full access to your bank or vault. You can raise or lower your per-bill limit anytime, or click <strong>Pause Auto-Pay</strong> to freeze all automatic payments immediately.
            </p>
            <div className="aegis-surface overflow-hidden p-3">
              <img src="/docs/vault-killswitch.svg" alt="Spending limits and instant pause switch" className="w-full rounded" />
            </div>
          </section>

          <section id="approvals" className="space-y-4">
            <h2 className="font-display text-xl font-bold">5. One-Click Approvals &amp; Payment Links</h2>
            <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              When a trusted vendor sends a bill above your auto-pay limit, it waits neatly in your <strong>Approvals</strong> tab so you can approve or decline it in one click. Every vendor also gets a simple Payment Link and QR code they can share with clients.
            </p>
            <div className="aegis-surface overflow-hidden p-3">
              <img src="/docs/queue-paylink.svg" alt="Approvals queue and shareable payment link" className="w-full rounded" />
            </div>
          </section>

          <section id="privacy" className="space-y-4">
            <h2 className="font-display text-xl font-bold">6. Private Payouts &amp; Easy Tax Records</h2>
            <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              Each payment is delivered to a fresh one-time account so competitors cannot look up your company&apos;s balance or see what you pay contractors. When tax season arrives, you can download a clean CSV or give your accountant a read-only View Pass.
            </p>
            <div className="aegis-surface overflow-hidden p-3">
              <img src="/docs/stealth-operator.svg" alt="Private payouts and read-only accountant pass" className="w-full rounded" />
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
