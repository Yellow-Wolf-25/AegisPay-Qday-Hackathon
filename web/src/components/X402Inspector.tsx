"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, ExternalLink, Copy, Check } from "lucide-react";
import type { X402Trace } from "@/lib/api";

export function X402Inspector({ trace }: { trace: X402Trace }) {
  const [open, setOpen] = useState(false);
  const [copiedStep, setCopiedStep] = useState<string | null>(null);
  const blocked = trace.step3HttpStatus !== 200;

  function copyHeader(id: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedStep(id);
    setTimeout(() => setCopiedStep(null), 1500);
  }

  return (
    <div
      className="mt-4 overflow-hidden rounded-lg border"
      style={{
        borderColor: "var(--border-hairline)",
        backgroundColor: "var(--bg-surface)",
      }}
    >
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer"
        style={{ backgroundColor: "var(--bg-subtle)" }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold" style={{ color: "var(--text-secondary)" }}>
            Verification Receipt
          </span>
          <span style={{ color: "var(--text-muted)" }}>
            · Bill Checked → Spending Limit Verified → {blocked ? "Stopped Safely" : "Payment Sent"}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-xs" style={{ color: "var(--text-muted)" }}>
          {open ? "Hide details" : "Show technical proof"}
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>

      {open && (
        <div className="divide-y text-xs" style={{ borderColor: "var(--border-hairline)" }}>
          <div className="p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="pill-neutral">Step 1</span>
                <span className="font-medium">Vendor Payment Request</span>
              </div>
              <button
                onClick={() => copyHeader("s1", trace.step1HeaderPaymentRequiredB64)}
                className="btn-outline inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
              >
                {copiedStep === "s1" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                Copy Request Proof
              </button>
            </div>
            <pre
              className="max-h-36 overflow-auto rounded-md border p-3 font-mono text-[11px] leading-relaxed"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
                color: "var(--text-secondary)",
              }}
            >
              {JSON.stringify(trace.step1Requirement, null, 2)}
            </pre>
          </div>

          <div className="p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="pill-neutral">Step 2</span>
                <span className="font-medium">Assistant Spending Approval</span>
              </div>
              <button
                onClick={() => copyHeader("s2", trace.step2HeaderXPaymentB64)}
                className="btn-outline inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
              >
                {copiedStep === "s2" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                Copy Approval Proof
              </button>
            </div>
            <pre
              className="max-h-40 overflow-auto rounded-md border p-3 font-mono text-[11px] leading-relaxed"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
                color: "var(--text-secondary)",
              }}
            >
              {JSON.stringify(trace.step2SignedPayload, null, 2)}
            </pre>
          </div>

          <div className="p-4">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={blocked ? "pill-err" : "pill-ok"}>
                  {blocked ? "Blocked" : "Completed"}
                </span>
                <span className="font-medium">Vault Safety Check</span>
              </div>
              {!blocked && trace.step3Settlement && (
                <a
                  href={trace.step3Settlement.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium underline"
                  style={{ color: "var(--text-secondary)" }}
                >
                  View on Network Explorer <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            {blocked ? (
              <p className="mt-1 text-xs" style={{ color: "var(--status-err-text)" }}>
                <strong>Stopped:</strong> {trace.step3ErrorMessage}
              </p>
            ) : (
              trace.step3Settlement && (
                <div className="mt-1 space-y-1 text-xs" style={{ color: "var(--text-secondary)" }}>
                  <p>
                    Sent <strong className="tabular-nums">{trace.step3Settlement.amountDisplay}</strong> to private one-time account{" "}
                    <code className="font-mono">{trace.step3Settlement.recipientStealthAddress}</code>
                  </p>
                  <p style={{ color: "var(--text-muted)" }}>
                    Transfer fee: $0.00 (Covered automatically)
                  </p>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
