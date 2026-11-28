"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, Terminal, ExternalLink, Lock, ShieldAlert, CheckCircle2 } from "lucide-react";
import type { X402Trace } from "@/lib/api";

export function X402Inspector({ trace }: { trace: X402Trace }) {
  const [open, setOpen] = useState(false);
  const blocked = trace.step3HttpStatus !== 200;

  return (
    <div
      className="mt-4 overflow-hidden rounded-2xl border-[1.5px]"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold cursor-pointer"
      >
        <span className="flex items-center gap-2">
          <Terminal className="h-4 w-4" />
          {open ? "Hide" : "Show"} Technical Proof (x402 Protocol: 402 → EIP-712 → {blocked ? "403 Blocked" : "200 Settled"})
        </span>
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {open && (
        <div className="space-y-3 border-t p-4 text-xs" style={{ borderColor: "var(--border-subtle)" }}>
          {/* Step 1: HTTP 402 */}
          <div className="rounded-xl border p-3" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-bold">1. Vendor API → HTTP 402 Payment Required</span>
              <span className="rounded bg-[#e5ff00] px-2 py-0.5 font-mono text-[10px] font-black text-black">
                STATUS 402
              </span>
            </div>
            <div className="font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
              Header: <code>X-PAYMENT-REQUIRED: {trace.step1HeaderPaymentRequiredB64.slice(0, 48)}...</code>
            </div>
            <pre
              className="mt-2 max-h-40 overflow-auto rounded-lg p-2.5 font-mono text-[11px]"
              style={{ backgroundColor: "var(--bg-elevated)" }}
            >
              {JSON.stringify(trace.step1Requirement, null, 2)}
            </pre>
          </div>

          {/* Step 2: Signed EIP-712 X-PAYMENT */}
          <div className="rounded-xl border p-3" style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-bold">
                <Lock className="h-3.5 w-3.5" />
                2. AI Agent → Retry with Scoped EIP-712 X-PAYMENT Header
              </span>
              <span className="rounded border px-2 py-0.5 font-mono text-[10px] font-bold" style={{ borderColor: "var(--border-subtle)" }}>
                EIP-712 + NONCE
              </span>
            </div>
            <div className="font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
              Header: <code>X-PAYMENT: {trace.step2HeaderXPaymentB64.slice(0, 48)}...</code>
            </div>
            <pre
              className="mt-2 max-h-44 overflow-auto rounded-lg p-2.5 font-mono text-[11px]"
              style={{ backgroundColor: "var(--bg-elevated)" }}
            >
              {JSON.stringify(trace.step2SignedPayload, null, 2)}
            </pre>
          </div>

          {/* Step 3: PolicyVault Facilitator Outcome */}
          <div
            className="rounded-xl border p-3"
            style={{
              backgroundColor: blocked ? "var(--danger-bg)" : "var(--success-bg)",
              borderColor: blocked ? "var(--danger-border)" : "var(--success-border)",
              color: blocked ? "var(--danger-text)" : "var(--success-text)",
            }}
          >
            <div className="mb-1.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-bold">
                {blocked ? <ShieldAlert className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                3. Rust Facilitator → PolicyVault.sol (Aevum 44005)
              </span>
              <span className="rounded bg-black/80 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                STATUS {trace.step3HttpStatus}
              </span>
            </div>
            {blocked ? (
              <div className="space-y-1">
                <p className="font-mono font-bold">EVM Revert: {trace.step3ErrorCode}</p>
                <p>{trace.step3ErrorMessage}</p>
              </div>
            ) : (
              trace.step3Settlement && (
                <div className="space-y-1.5">
                  <p className="font-semibold">
                    Settled {trace.step3Settlement.amountDisplay} privately to 1-time stealth locker{" "}
                    <code className="font-mono">{trace.step3Settlement.recipientStealthAddress}</code>
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-[11px]">
                    <span>Gas Sponsored by Rust Operator: <strong>YES ($0 user fee)</strong></span>
                    <a
                      href={trace.step3Settlement.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono underline"
                    >
                      View Tx on Aevum Explorer <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
