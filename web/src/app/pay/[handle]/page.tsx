"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, CheckCircle2, Lock, Shield, ShieldCheck, ExternalLink } from "lucide-react";
import { api, type CopilotResult, type PayeeRecord } from "@/lib/api";

export default function ShareablePayLinkPage() {
  const params = useParams();
  const handle = String(params?.handle || "acme-cloud");

  const [payee, setPayee] = useState<PayeeRecord | null>(null);
  const [amount, setAmount] = useState("25.00");
  const [memo, setMemo] = useState("Freelance milestone settlement");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CopilotResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getState()
      .then((st) => {
        const found = st.payees.find((p) => p.handle.toLowerCase() === handle.toLowerCase());
        setPayee(found || null);
      })
      .catch(() => setError("Rust Engine offline — start rust-engine on port 8402."));
  }, [handle]);

  async function handlePay(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const invoiceText = `INVOICE #INV-LINK-${Date.now().toString().slice(-4)}\nVendor: ${handle}\nAmount Due: ${amount} tUSD8\nMemo: ${memo}`;
      const res = await api.processInvoice(invoiceText);
      setResult(res);
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen px-4 py-10">
      <div className="mx-auto max-w-xl">
        <Link
          href="/app"
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-bold underline"
          style={{ color: "var(--text-muted)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to AegisPay Vault Dashboard
        </Link>

        <div className="aegis-card p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-black"
                style={{ backgroundColor: "var(--bg-accent)", color: "#09090b" }}
              >
                <Shield className="h-5 w-5 stroke-[2.5]" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                  AegisPay Private Pay Link
                </p>
                <h1 className="font-mono text-lg font-black">@{handle}</h1>
              </div>
            </div>

            {payee?.verified && (
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold"
                style={{
                  backgroundColor: "var(--success-bg)",
                  color: "var(--success-text)",
                  borderColor: "var(--success-border)",
                }}
              >
                <ShieldCheck className="h-3.5 w-3.5" /> CoP Verified
              </span>
            )}
          </div>

          <p className="mt-3 text-sm font-semibold">
            {payee ? payee.displayName : "Unregistered / Unverified Handle"}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-xs" style={{ color: "var(--text-muted)" }}>
            <Lock className="h-3.5 w-3.5" />
            Funds settle into a brand-new 1-time stealth address on QDay Aevum (44005). Main wallet never exposed.
          </p>

          <form onSubmit={handlePay} className="mt-6 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold">Amount (tUSD8)</label>
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="aegis-input w-full px-3.5 py-2.5 font-mono text-lg font-black"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold">Memo / Invoice Note</label>
              <input
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                className="aegis-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="aegis-btn-primary w-full rounded-xl py-3 text-sm cursor-pointer"
            >
              {busy ? "Settling Privately via x402..." : `Pay ${amount} tUSD8 Privately`}
            </button>
          </form>

          {error && (
            <div
              className="mt-4 rounded-xl border p-3 text-xs font-semibold"
              style={{
                backgroundColor: "var(--danger-bg)",
                borderColor: "var(--danger-border)",
                color: "var(--danger-text)",
              }}
            >
              {error}
            </div>
          )}

          {result && (
            <div
              className="mt-5 rounded-xl border p-4 text-xs"
              style={{
                backgroundColor:
                  result.decision === "AUTO_PAID" ? "var(--success-bg)" : "var(--warn-bg)",
                borderColor:
                  result.decision === "AUTO_PAID" ? "var(--success-border)" : "var(--warn-border)",
                color:
                  result.decision === "AUTO_PAID" ? "var(--success-text)" : "var(--warn-text)",
              }}
            >
              <p className="flex items-center gap-1.5 text-sm font-black">
                <CheckCircle2 className="h-4 w-4" /> {result.decision.replaceAll("_", " ")}
              </p>
              <p className="mt-1">{result.summary}</p>
              {result.x402Trace?.step3Settlement && (
                <a
                  href={result.x402Trace.step3Settlement.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1 font-mono underline"
                >
                  View Stealth Tx on Aevum Explorer <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}

          <div
            className="mt-6 flex items-center gap-4 rounded-xl border p-4"
            style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
          >
            <div className="rounded-lg bg-white p-2">
              <QRCodeSVG
                value={
                  typeof window !== "undefined"
                    ? window.location.href
                    : `https://aegispay.io/pay/${handle}`
                }
                size={76}
              />
            </div>
            <div className="text-xs">
              <p className="font-bold">Scan to Pay @{handle}</p>
              <p className="mt-0.5" style={{ color: "var(--text-muted)" }}>
                Protected by AegisPay Confirmation of Payee + ERC-5564 Stealth Privacy.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
