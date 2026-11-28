"use client";

import React, { useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  CheckCircle2,
  Eye,
  KeyRound,
  Lock,
  Plus,
  QrCode,
  Send,
  ShieldCheck,
  ExternalLink,
  Copy,
  Check,
} from "lucide-react";
import { api, type EngineState, type PayeeRecord, type ScannedStealthMatch } from "@/lib/api";
import { shortAddr } from "@/lib/aevum";

interface StealthInboxPanelProps {
  state: EngineState;
  onRefresh: () => Promise<void>;
}

export function StealthInboxPanel({ state, onRefresh }: StealthInboxPanelProps) {
  const [newHandle, setNewHandle] = useState("");
  const [newDisplay, setNewDisplay] = useState("");
  const [regBusy, setRegBusy] = useState(false);

  const [selectedPayeeHandle, setSelectedPayeeHandle] = useState<string>(
    state.payees[0]?.handle || "acme-cloud"
  );
  const [auditorViewKey, setAuditorViewKey] = useState("");
  const [auditorSpendPub, setAuditorSpendPub] = useState("");
  const [scanMatches, setScanMatches] = useState<ScannedStealthMatch[] | null>(null);
  const [scanBusy, setScanBusy] = useState(false);

  const [claimDest, setClaimDest] = useState("0x71C7656EC7ab88b098defB751B7401B5f6d8976F");
  const [claimBusyId, setClaimBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedHandle, setCopiedHandle] = useState<string | null>(null);
  const [qrPayee, setQrPayee] = useState<PayeeRecord | null>(null);

  const activePayee = state.payees.find((p) => p.handle === selectedPayeeHandle) || state.payees[0];

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!newHandle.trim() || !newDisplay.trim()) return;
    setRegBusy(true);
    setStatusMsg(null);
    try {
      await api.registerPayee(newHandle.trim(), newDisplay.trim());
      setSelectedPayeeHandle(newHandle.trim().toLowerCase());
      setNewHandle("");
      setNewDisplay("");
      await onRefresh();
      setStatusMsg("Verified Payee registered with fresh ERC-5564 Stealth Meta-Address!");
    } catch (err: unknown) {
      setStatusMsg((err as Error).message);
    } finally {
      setRegBusy(false);
    }
  }

  async function handleScan(useCustomAuditorKeys: boolean) {
    setScanBusy(true);
    setStatusMsg(null);
    try {
      const viewPriv = useCustomAuditorKeys
        ? auditorViewKey.trim()
        : activePayee?.demoViewingPrivKey || "";
      const spendPub = useCustomAuditorKeys
        ? auditorSpendPub.trim()
        : activePayee?.spendingPubKey || "";

      if (!viewPriv || !spendPub) {
        throw new Error("Select a vendor or paste a Viewing Key + Spending PubKey to scan.");
      }
      const res = await api.scanWithViewKey(viewPriv, spendPub);
      setScanMatches(res.matches);
      setStatusMsg(
        `Scanned StealthAnnouncer with Read-Only View Key: found ${res.count} hidden payment(s).`
      );
    } catch (err: unknown) {
      setStatusMsg((err as Error).message);
    } finally {
      setScanBusy(false);
    }
  }

  async function handleClaim(annId: string) {
    if (!activePayee?.demoSpendingPrivKey || !activePayee?.demoViewingPrivKey) {
      setStatusMsg("Spending key is required locally to unlock this stealth locker.");
      return;
    }
    setClaimBusyId(annId);
    setStatusMsg(null);
    try {
      const res = await api.claimStealthPrivately({
        announcementId: annId,
        destinationAddress: claimDest.trim(),
        spendingPrivKey: activePayee.demoSpendingPrivKey,
        viewingPrivKey: activePayee.demoViewingPrivKey,
      });
      await onRefresh();
      await handleScan(false);
      setStatusMsg(
        `Gasless Claim Complete! Swept ${res.amountTusd8} tUSD8 -> ${shortAddr(res.destinationAddress)} (Operator fee: $0.00).`
      );
    } catch (err: unknown) {
      setStatusMsg((err as Error).message);
    } finally {
      setClaimBusyId(null);
    }
  }

  function loadDemoAuditorKeys() {
    if (!activePayee) return;
    setAuditorViewKey(activePayee.demoViewingPrivKey || "");
    setAuditorSpendPub(activePayee.spendingPubKey);
  }

  function copyPayLink(handle: string) {
    const url = `${window.location.origin}/pay/${handle}`;
    navigator.clipboard.writeText(url);
    setCopiedHandle(handle);
    setTimeout(() => setCopiedHandle(null), 1800);
  }

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div
          className="rounded-xl border px-4 py-3 text-sm font-medium"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--bg-accent)",
          }}
        >
          {statusMsg}
        </div>
      )}

      {/* Top Grid: Confirmation of Payee Directory + Register New Payee */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="aegis-card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-extrabold">
                <ShieldCheck className="h-5 w-5" />
                Confirmation of Payee (CoP) Directory
              </h2>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Verified handles linked to ERC-5564 Stealth Meta-Addresses + shareable Private Pay Links.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {state.payees.map((p) => (
              <div
                key={p.handle}
                className="flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold">@{p.handle}</span>
                    {p.verified && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: "var(--success-bg)",
                          color: "var(--success-text)",
                          borderColor: "var(--success-border)",
                        }}
                      >
                        <CheckCircle2 className="h-3 w-3" /> CoP Verified
                      </span>
                    )}
                    <span className="rounded-full bg-[#e5ff00] px-2 py-0.5 text-[10px] font-black text-black">
                      STEALTH ON
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-semibold">{p.displayName}</p>
                  <p className="mt-1 truncate font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
                    Stealth Spend PubKey: {shortAddr(p.spendingPubKey)} · View PubKey: {shortAddr(p.viewingPubKey)}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    onClick={() => copyPayLink(p.handle)}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
                  >
                    {copiedHandle === p.handle ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy Link
                  </button>
                  <button
                    onClick={() => setQrPayee(qrPayee?.handle === p.handle ? null : p)}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                    style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
                  >
                    <QrCode className="h-3.5 w-3.5" /> QR
                  </button>
                  <Link
                    href={`/pay/${p.handle}`}
                    className="aegis-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs"
                  >
                    Pay Link <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {qrPayee && (
            <div
              className="mt-4 flex flex-col items-center gap-4 rounded-xl border p-4 sm:flex-row"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--bg-accent)" }}
            >
              <div className="rounded-xl bg-white p-3">
                <QRCodeSVG
                  value={
                    typeof window !== "undefined"
                      ? `${window.location.origin}/pay/${qrPayee.handle}`
                      : `https://aegispay.io/pay/${qrPayee.handle}`
                  }
                  size={112}
                />
              </div>
              <div className="space-y-1 text-center sm:text-left">
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                  Shareable Private Payment Link
                </p>
                <p className="text-base font-extrabold">{qrPayee.displayName}</p>
                <p className="font-mono text-xs">/pay/{qrPayee.handle}</p>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Anyone scanning this pays tUSD8 into a brand-new 1-time stealth locker — your main wallet stays 100% hidden.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Register Payee Form */}
        <form onSubmit={handleRegister} className="aegis-card flex flex-col justify-between p-5">
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 text-base font-extrabold">
              <Plus className="h-4 w-4" />
              Register Verified Payee
            </h3>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Generates a fresh secp256k1 Spending + Viewing keypair in Rust and registers a Confirmation of Payee handle.
            </p>
            <div>
              <label className="mb-1 block text-xs font-bold">Handle (lowercase)</label>
              <input
                value={newHandle}
                onChange={(e) => setNewHandle(e.target.value)}
                placeholder="e.g. nova-studio"
                className="aegis-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Verified Business / Freelancer Name</label>
              <input
                value={newDisplay}
                onChange={(e) => setNewDisplay(e.target.value)}
                placeholder="e.g. Nova Design LLC"
                className="aegis-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={regBusy || !newHandle.trim() || !newDisplay.trim()}
            className="aegis-btn-primary mt-4 w-full rounded-xl py-2.5 text-sm cursor-pointer"
          >
            {regBusy ? "Generating Stealth Keys..." : "Register + Generate Stealth Keys"}
          </button>
        </form>
      </div>

      {/* Bottom Grid: Private Stealth Inbox + Read-Only Auditor View Key Mode */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Freelancer / Vendor Private Stealth Inbox */}
        <div className="aegis-card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-base font-extrabold">
                <Lock className="h-4 w-4" />
                Private Stealth Inbox (Receiver Side)
              </h3>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Scan hidden lockers & claim privately via Rust Operator (0% fee, zero gas needed!).
              </p>
            </div>
            <select
              value={selectedPayeeHandle}
              onChange={(e) => setSelectedPayeeHandle(e.target.value)}
              className="aegis-input px-3 py-1.5 text-xs font-bold"
            >
              {state.payees.map((p) => (
                <option key={p.handle} value={p.handle}>
                  @{p.handle}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-4 space-y-2">
            <label className="block text-xs font-bold">Sweep Destination Address (Your Bank / Exchange / Wallet)</label>
            <div className="flex gap-2">
              <input
                value={claimDest}
                onChange={(e) => setClaimDest(e.target.value)}
                className="aegis-input flex-1 px-3 py-2 font-mono text-xs"
              />
              <button
                onClick={() => handleScan(false)}
                disabled={scanBusy}
                className="aegis-btn-primary shrink-0 rounded-xl px-4 py-2 text-xs cursor-pointer"
              >
                {scanBusy ? "Scanning..." : "Scan Lockers"}
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {(scanMatches ?? state.announcements.filter((a) => a.payeeHandle === selectedPayeeHandle).map((a) => ({
              announcement: a,
              sharedSecretHash: "Click 'Scan Lockers' to derive ECDH proof",
              auditorReadableOnly: true,
            }))).length === 0 ? (
              <div
                className="rounded-xl border border-dashed p-6 text-center text-xs"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
              >
                No stealth payments yet for @{selectedPayeeHandle}. Run Scenario 1 in the AI Copilot tab to watch a private payment arrive here!
              </div>
            ) : (
              (scanMatches ?? state.announcements.filter((a) => a.payeeHandle === selectedPayeeHandle).map((a) => ({
                announcement: a,
                sharedSecretHash: "",
                auditorReadableOnly: true,
              }))).map(({ announcement }) => (
                <div
                  key={announcement.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border p-3.5 sm:flex-row sm:items-center"
                  style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black">{announcement.amountTusd8} tUSD8</span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: announcement.claimed ? "var(--success-bg)" : "#e5ff00",
                          color: announcement.claimed ? "var(--success-text)" : "#09090b",
                        }}
                      >
                        {announcement.claimed ? "CLAIMED PRIVATELY" : "UNCLAIMED LOCKER"}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
                      1-Time Locker: {shortAddr(announcement.stealthAddress)}
                    </p>
                  </div>

                  {!announcement.claimed && (
                    <button
                      onClick={() => handleClaim(announcement.id)}
                      disabled={claimBusyId === announcement.id}
                      className="aegis-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {claimBusyId === announcement.id ? "Relaying..." : "Claim Gasless"}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Read-Only Auditor View Key Mode (Compliant Privacy!) */}
        <div className="aegis-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-extrabold">
                <Eye className="h-4 w-4" />
                Read-Only Auditor View Key Mode
              </h3>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Compliant Privacy: accountants & auditors verify private income with ZERO spending power.
              </p>
            </div>
            <button
              onClick={loadDemoAuditorKeys}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold cursor-pointer"
              style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
            >
              <KeyRound className="h-3.5 w-3.5" /> Load @{selectedPayeeHandle} View Key
            </button>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="mb-1 block text-xs font-bold">Viewing Private Key (Read-Only — Cannot Spend!)</label>
              <input
                value={auditorViewKey}
                onChange={(e) => setAuditorViewKey(e.target.value)}
                placeholder="0x... (Viewing key shared with CPA/auditor)"
                className="aegis-input w-full px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Payee Public Spending Key (33-byte Compressed)</label>
              <input
                value={auditorSpendPub}
                onChange={(e) => setAuditorSpendPub(e.target.value)}
                placeholder="0x02... or 0x03..."
                className="aegis-input w-full px-3 py-2 font-mono text-xs"
              />
            </div>

            <button
              onClick={() => handleScan(true)}
              disabled={scanBusy || !auditorViewKey.trim() || !auditorSpendPub.trim()}
              className="aegis-btn-primary w-full rounded-xl py-2.5 text-xs cursor-pointer"
            >
              {scanBusy ? "Running ECDH secp256k1 Scan..." : "Verify Private Payments (Read-Only Audit)"}
            </button>

            <div
              className="rounded-xl border p-3 text-xs"
              style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
            >
              <p className="font-bold">Why Enterprises & Regulators Love This:</p>
              <p className="mt-1" style={{ color: "var(--text-muted)" }}>
                Unlike mixers (which pool funds with hackers and get CEX accounts frozen), AegisPay keeps every transfer clean & unmixed. Sharing this View Key lets your CPA mathematically decrypt your entire payment history while keeping your spending key 100% locked.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
