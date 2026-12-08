"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, ExternalLink, ShieldCheck, AlertTriangle, Lock } from "lucide-react";
import { api, type CopilotResult, type PayeeRecord } from "@/lib/api";
import { useTheme } from "@/lib/theme";
import { Navbar } from "@/components/Navbar";
import { AegisLogo } from "@/components/AegisLogo";
import { X402Inspector } from "@/components/X402Inspector";

const AMOUNT_PRESETS = [
  { label: "$18.50", value: "18.50", hint: "Instant Pay" },
  { label: "$25.00", value: "25.00", hint: "Instant Pay" },
  { label: "$45.00", value: "45.00", hint: "Instant Pay" },
  { label: "$120.00", value: "120.00", hint: "Needs Approval" },
];

export default function ShareablePayLinkPage() {
  const { darkMode, toggleTheme } = useTheme();
  const params = useParams();
  const handle = String(params?.handle || "acme-cloud")
    .trim()
    .replace(/^@/, "")
    .toLowerCase();

  const [loadingPayee, setLoadingPayee] = useState(true);
  const [payee, setPayee] = useState<PayeeRecord | null>(null);
  const [sessionRevoked, setSessionRevoked] = useState(false);
  const [amount, setAmount] = useState("25.00");
  const [memo, setMemo] = useState("Monthly cloud hosting invoice");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CopilotResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoadingPayee(true);
    api
      .getState()
      .then((st) => {
        const found = st.payees.find((p) => p.handle.toLowerCase() === handle);
        setPayee(found || null);
        setSessionRevoked(Boolean(st.session?.revoked));
      })
      .catch(() => setError("Server is offline — make sure the backend service is running."))
      .finally(() => setLoadingPayee(false));
  }, [handle]);

  const isVerifiedPayee = Boolean(payee && payee.active && payee.verified);

  async function handlePay(e: React.FormEvent) {
    e.preventDefault();
    if (!isVerifiedPayee) return;
    setBusy(true);
    setError(null);
    try {
      const invoiceText = `INVOICE #INV-LINK-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 90 + 10)}\nVendor: ${handle}\nAmount Due: ${amount} tUSD8\nMemo: ${memo}`;
      const res = await api.processInvoice(invoiceText);
      setResult(res);
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen pb-20">
      <Navbar darkMode={darkMode} onToggleTheme={toggleTheme} sessionRevoked={sessionRevoked} />

      <main className="mx-auto max-w-5xl px-4 pt-8 sm:px-6 sm:pt-12">
        <Link
          href="/app"
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold"
          style={{ color: "var(--text-muted)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
        </Link>

        <div className="aegis-elevated grid overflow-hidden lg:grid-cols-12">
          {/* Left 5 Cols: Merchant Summary */}
          <div
            className="flex flex-col justify-between p-6 sm:p-9 lg:col-span-5"
            style={{ backgroundColor: "var(--rail-bg)", color: "var(--rail-text)" }}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AegisLogo size={26} inverted />
                  <span className="text-xs font-medium text-stone-300">Payment Request</span>
                </div>
                {loadingPayee ? (
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-stone-300">
                    Checking Vendor...
                  </span>
                ) : isVerifiedPayee ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <ShieldCheck className="h-3 w-3" /> Verified Vendor
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-red-300">
                    <AlertTriangle className="h-3 w-3" /> Unapproved Sender
                  </span>
                )}
              </div>

              <div className="mt-8">
                <p className="text-xs text-stone-400">Pay to</p>
                <h1 className="font-display mt-1 text-xl font-bold text-white">
                  {loadingPayee
                    ? "Verifying recipient..."
                    : isVerifiedPayee && payee
                    ? payee.displayName
                    : `Unregistered Handle (@${handle})`}
                </h1>
                <p className="mt-0.5 font-mono text-xs text-[#e5b84b]">@{handle}</p>

                <p className="font-display tabular-nums mt-6 text-4xl font-bold text-white">
                  ${amount}{" "}
                  <span className="text-sm font-normal text-stone-400">USD</span>
                </p>
              </div>

              <div className="mt-8 space-y-2.5 border-t border-white/10 pt-5 text-xs text-stone-300">
                <div className="flex justify-between">
                  <span className="text-stone-400">Subtotal</span>
                  <span className="font-mono tabular-nums">${amount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400">Privacy Protection</span>
                  <span className={isVerifiedPayee ? "text-emerald-300" : "text-stone-400"}>
                    {isVerifiedPayee ? "Private One-Time Account" : "Unavailable (Unapproved)"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-400">Transfer Fee</span>
                  <span className="font-mono">$0.00 (Free)</span>
                </div>
              </div>
            </div>

            <div className="mt-8 flex items-center gap-3.5 rounded-xl border border-white/10 bg-white/[0.05] p-3.5">
              <div className="rounded-lg bg-white p-2">
                <QRCodeSVG
                  value={
                    typeof window !== "undefined"
                      ? window.location.href
                      : `https://aegispay-qday-hackathon-web.vercel.app/pay/${handle}`
                  }
                  size={64}
                />
              </div>
              <div className="text-xs">
                <p className="font-semibold text-white">Scan to Pay on Mobile</p>
                <p className="mt-0.5 text-stone-400">
                  Keeps both your balance and the vendor&apos;s main wallet private.
                </p>
              </div>
            </div>
          </div>

          {/* Right 7 Cols: Payment Form */}
          <div className="p-6 sm:p-9 lg:col-span-7" style={{ backgroundColor: "var(--bg-surface)" }}>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold">Complete Payment</h2>
                <p className="mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
                  Bills within your $50 limit go through immediately; larger bills wait for approval.
                </p>
              </div>
              <Lock className="h-4 w-4" style={{ color: "var(--accent)" }} />
            </div>

            {!loadingPayee && !isVerifiedPayee && (
              <div
                className="mt-5 rounded-xl border p-4 text-xs leading-relaxed"
                style={{
                  backgroundColor: "var(--status-err-bg)",
                  borderColor: "var(--status-err-border)",
                  color: "var(--status-err-text)",
                }}
              >
                <p className="font-semibold">Unapproved Vendor (@{handle})</p>
                <p className="mt-1">
                  This username is not on your Approved Vendors list, so AegisPay blocks automatic payments to protect your account from impersonators. Add{" "}
                  <code className="font-mono">@{handle}</code> in{" "}
                  <Link href="/app" className="font-semibold underline">
                    Vendors &amp; Inbox
                  </Link>{" "}
                  first if you trust this business.
                </p>
              </div>
            )}

            <div className="mt-5">
              <label
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Quick Sample Amounts
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {AMOUNT_PRESETS.map((p) => {
                  const active = amount === p.value;
                  return (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => setAmount(p.value)}
                      className="rounded-lg border px-2.5 py-2 text-left transition-all cursor-pointer"
                      style={{
                        borderColor: active ? "var(--accent)" : "var(--border-hairline)",
                        backgroundColor: active ? "var(--accent-soft)" : "var(--bg-subtle)",
                      }}
                    >
                      <span className="block font-mono text-xs font-bold">{p.label}</span>
                      <span className="block text-[10px]" style={{ color: "var(--text-muted)" }}>
                        {p.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handlePay} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold">Amount ($)</label>
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="input-field tabular-nums w-full px-3.5 py-2.5 font-mono text-base font-bold"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold">Note or Invoice Number</label>
                <input
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  className="input-field w-full px-3.5 py-2.5"
                />
              </div>

              <button
                type="submit"
                disabled={busy || loadingPayee || !isVerifiedPayee}
                className="btn-ink w-full py-3 text-sm cursor-pointer"
              >
                {loadingPayee
                  ? "Checking Vendor..."
                  : !isVerifiedPayee
                  ? "Blocked — Unapproved Vendor"
                  : busy
                  ? "Sending Payment..."
                  : `Pay $${amount} Now`}
              </button>
            </form>

            {error && (
              <div
                className="mt-4 rounded-lg border p-3 text-xs"
                style={{
                  backgroundColor: "var(--status-err-bg)",
                  borderColor: "var(--status-err-border)",
                  color: "var(--status-err-text)",
                }}
              >
                {error}
              </div>
            )}

            {result && (
              <div className="aegis-well mt-6 space-y-2 p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-bold">Payment Status</span>
                  {result.decision === "AUTO_PAID" && <span className="pill-ok">Paid Instantly</span>}
                  {result.decision === "QUEUED_FOR_APPROVAL" && (
                    <span className="pill-warn">Saved for Approval</span>
                  )}
                  {result.decision === "BLOCKED_BY_POLICY_VAULT" && (
                    <span className="pill-err">Blocked Safely</span>
                  )}
                </div>
                <p style={{ color: "var(--text-secondary)" }}>{result.summary}</p>
                {result.x402Trace?.step3Settlement && (
                  <a
                    href={result.x402Trace.step3Settlement.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 pt-1 font-semibold underline"
                    style={{ color: "var(--accent)" }}
                  >
                    View Network Receipt <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {result.x402Trace && <X402Inspector trace={result.x402Trace} />}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
