"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { QrCode, ExternalLink, Copy, Check, Plus, Eye } from "lucide-react";
import {
  api,
  getLocalStealthKeys,
  saveLocalStealthKeys,
  type EngineState,
  type PayeeRecord,
  type ScannedStealthMatch,
  type StealthKeyBundle,
} from "@/lib/api";
import {
  getSavedWalletSession,
  shortAddr,
  WALLET_SYNC_EVENT,
  type ConnectedWalletSession,
} from "@/lib/aevum";

interface StealthInboxPanelProps {
  state: EngineState;
  onRefresh: () => Promise<void>;
}

export function StealthInboxPanel({ state, onRefresh }: StealthInboxPanelProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newHandle, setNewHandle] = useState("");
  const [newDisplay, setNewDisplay] = useState("");
  const [regBusy, setRegBusy] = useState(false);
  const [freshKeyBackup, setFreshKeyBackup] = useState<{
    handle: string;
    keys: StealthKeyBundle;
  } | null>(null);

  const [selectedPayeeHandle, setSelectedPayeeHandle] = useState<string>(
    state.payees[0]?.handle || "acme-cloud"
  );
  const [auditorViewKey, setAuditorViewKey] = useState("");
  const [auditorSpendPub, setAuditorSpendPub] = useState("");
  const [scanMatches, setScanMatches] = useState<ScannedStealthMatch[] | null>(null);
  const [isAuditorReadOnlyMode, setIsAuditorReadOnlyMode] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);

  const [claimDest, setClaimDest] = useState(
    () => getSavedWalletSession()?.address || "0x71C7656EC7ab88b098defB751B7401B5f6d8976F"
  );
  const [claimBusyId, setClaimBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedHandle, setCopiedHandle] = useState<string | null>(null);
  const [qrPayee, setQrPayee] = useState<PayeeRecord | null>(null);

  useEffect(() => {
    const onSync = (e: Event) => {
      const next = (e as CustomEvent<ConnectedWalletSession | null>).detail;
      if (next?.address) setClaimDest(next.address);
    };
    window.addEventListener(WALLET_SYNC_EVENT, onSync);
    return () => window.removeEventListener(WALLET_SYNC_EVENT, onSync);
  }, []);

  const activePayee = state.payees.find((p) => p.handle === selectedPayeeHandle) || state.payees[0];

  function resolvePayeeSecrets(payee?: PayeeRecord): { viewPriv: string; spendPriv: string } {
    if (!payee) return { viewPriv: "", spendPriv: "" };
    const local = getLocalStealthKeys(payee.handle);
    if (local) {
      return { viewPriv: local.viewingPrivKey, spendPriv: local.spendingPrivKey };
    }
    return {
      viewPriv: payee.demoViewingPrivKey || "",
      spendPriv: payee.demoSpendingPrivKey || "",
    };
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!newHandle.trim() || !newDisplay.trim()) return;
    setRegBusy(true);
    setStatusMsg(null);
    try {
      const cleanHandle = newHandle.trim().replace(/^@/, "").toLowerCase();
      const res = await api.registerPayee(cleanHandle, newDisplay.trim());
      if (res.stealthKeys) {
        saveLocalStealthKeys(cleanHandle, res.stealthKeys);
        setFreshKeyBackup({ handle: cleanHandle, keys: res.stealthKeys });
      }
      setSelectedPayeeHandle(cleanHandle);
      setScanMatches(null);
      setIsAuditorReadOnlyMode(false);
      setNewHandle("");
      setNewDisplay("");
      setShowAddForm(false);
      await onRefresh();
      setStatusMsg(
        `Added @${cleanHandle} to your approved vendors. Private receiving keys saved in this browser.`
      );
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
      const secrets = resolvePayeeSecrets(activePayee);
      const viewPriv = useCustomAuditorKeys ? auditorViewKey.trim() : secrets.viewPriv;
      const spendPub = useCustomAuditorKeys
        ? auditorSpendPub.trim()
        : activePayee?.spendingPubKey || "";

      if (!viewPriv || !spendPub) {
        throw new Error("Choose a vendor or fill in the Accountant Read-Only Access fields first.");
      }
      const res = await api.scanWithViewKey(viewPriv, spendPub);
      setScanMatches(res.matches);
      setIsAuditorReadOnlyMode(useCustomAuditorKeys);
      setStatusMsg(
        useCustomAuditorKeys
          ? `Read-only accountant check complete: verified ${res.count} payment(s) (view-only, withdrawals disabled).`
          : `Checked private inbox: found ${res.count} payment(s).`
      );
    } catch (err: unknown) {
      setStatusMsg((err as Error).message);
    } finally {
      setScanBusy(false);
    }
  }

  async function handleClaim(annId: string, payeeHandle: string) {
    if (isAuditorReadOnlyMode) {
      setStatusMsg("Withdrawals are disabled in Accountant Read-Only View. Switch to vendor inbox to withdraw.");
      return;
    }
    const targetPayee = state.payees.find((p) => p.handle === payeeHandle) || activePayee;
    const secrets = resolvePayeeSecrets(targetPayee);
    if (!secrets.spendPriv || !secrets.viewPriv) {
      setStatusMsg("Private withdrawal key for this vendor is not stored in this browser.");
      return;
    }
    setClaimBusyId(annId);
    setStatusMsg(null);
    try {
      const res = await api.claimStealthPrivately({
        announcementId: annId,
        destinationAddress: claimDest.trim(),
        spendingPrivKey: secrets.spendPriv,
        viewingPrivKey: secrets.viewPriv,
      });
      await onRefresh();
      setScanMatches(null);
      setStatusMsg(
        `Withdrew $${res.amountTusd8} to ${shortAddr(res.destinationAddress)} ($0.00 fee).`
      );
    } catch (err: unknown) {
      setStatusMsg((err as Error).message);
    } finally {
      setClaimBusyId(null);
    }
  }

  function loadDemoAuditorKeys() {
    if (!activePayee) return;
    const secrets = resolvePayeeSecrets(activePayee);
    setAuditorViewKey(secrets.viewPriv);
    setAuditorSpendPub(activePayee.spendingPubKey);
  }

  function copyPayLink(handle: string) {
    const url = `${window.location.origin}/pay/${handle}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedHandle(handle);
    setTimeout(() => setCopiedHandle(null), 1600);
  }

  const displayedLockers =
    scanMatches ??
    state.announcements
      .filter((a) => a.payeeHandle === selectedPayeeHandle)
      .map((a) => ({
        announcement: a,
        sharedSecretHash: "",
        auditorReadableOnly: true,
      }));

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="aegis-surface flex items-center justify-between px-4 py-3 text-xs font-medium">
          <span>{statusMsg}</span>
          <button
            onClick={() => setStatusMsg(null)}
            className="ml-4 underline cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            Dismiss
          </button>
        </div>
      )}

      {freshKeyBackup && (
        <div className="aegis-surface p-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold">
              Private Receiving Pass Created for @{freshKeyBackup.handle}
            </span>
            <button
              onClick={() => setFreshKeyBackup(null)}
              className="underline cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              Close
            </button>
          </div>
          <p className="mt-1" style={{ color: "var(--text-muted)" }}>
            Saved privately on your device so only you can withdraw incoming payments.
          </p>
          <div className="mt-3 grid gap-2 font-mono text-[11px] sm:grid-cols-2">
            <div className="aegis-well truncate p-2.5">
              Accountant View Pass: {freshKeyBackup.keys.viewingPrivKey}
            </div>
            <div className="aegis-well truncate p-2.5">
              Account ID: {freshKeyBackup.keys.spendingPubKey}
            </div>
          </div>
        </div>
      )}

      {/* Approved Vendors Directory */}
      <div className="aegis-surface overflow-hidden">
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div>
            <h2 className="font-display text-base font-bold">Approved Vendors</h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
              Trusted businesses and contractors your assistant is allowed to pay automatically.
            </p>
          </div>
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="btn-ink inline-flex items-center gap-1.5 px-3.5 py-2 text-xs cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {showAddForm ? "Cancel" : "Add Vendor"}
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleRegister}
            className="grid gap-3 border-b p-5 sm:grid-cols-12"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-hairline)",
            }}
          >
            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-semibold">Vendor Handle</label>
              <input
                value={newHandle}
                onChange={(e) => setNewHandle(e.target.value)}
                placeholder="nova-studio"
                className="input-field w-full px-3 py-2 font-mono"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="mb-1 block text-xs font-semibold">Business or Full Name</label>
              <input
                value={newDisplay}
                onChange={(e) => setNewDisplay(e.target.value)}
                placeholder="Nova Design Studio LLC"
                className="input-field w-full px-3 py-2"
              />
            </div>
            <div className="flex items-end sm:col-span-3">
              <button
                type="submit"
                disabled={regBusy || !newHandle.trim() || !newDisplay.trim()}
                className="btn-ink w-full py-2 text-xs cursor-pointer"
              >
                {regBusy ? "Saving..." : "Approve Vendor"}
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Business Name</th>
                <th>Trust Status</th>
                <th className="text-right">Shareable Payment Link</th>
              </tr>
            </thead>
            <tbody>
              {state.payees.map((p) => (
                <tr key={p.handle}>
                  <td className="font-mono font-semibold">@{p.handle}</td>
                  <td>
                    <div className="font-medium">{p.displayName}</div>
                    <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                      Private one-time accounts enabled
                    </div>
                  </td>
                  <td>
                    {p.verified ? (
                      <span className="pill-ok">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: "var(--status-ok-dot)" }}
                        />
                        Approved
                      </span>
                    ) : (
                      <span className="pill-warn">Unverified</span>
                    )}
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => copyPayLink(p.handle)}
                        className="btn-outline inline-flex items-center gap-1 px-2.5 py-1 text-xs cursor-pointer"
                      >
                        {copiedHandle === p.handle ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        Copy Link
                      </button>
                      <button
                        onClick={() => setQrPayee(qrPayee?.handle === p.handle ? null : p)}
                        className="btn-outline inline-flex items-center gap-1 px-2 py-1 text-xs cursor-pointer"
                        aria-label={`Show QR code for @${p.handle}`}
                        title="Show QR code"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                      </button>
                      <Link
                        href={`/pay/${p.handle}`}
                        className="btn-outline inline-flex items-center gap-1 px-2.5 py-1 text-xs"
                      >
                        Open <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {qrPayee && (
          <div
            className="flex flex-col items-center gap-4 border-t p-5 sm:flex-row"
            style={{
              borderColor: "var(--border-hairline)",
              backgroundColor: "var(--bg-subtle)",
            }}
          >
            <div className="rounded-lg border bg-white p-2.5" style={{ borderColor: "var(--border-hairline)" }}>
              <QRCodeSVG
                value={
                  typeof window !== "undefined"
                    ? `${window.location.origin}/pay/${qrPayee.handle}`
                    : `https://aegispay-qday-hackathon-web.vercel.app/pay/${qrPayee.handle}`
                }
                size={92}
              />
            </div>
            <div className="text-xs">
              <p className="font-semibold">{qrPayee.displayName}</p>
              <p className="mt-0.5 font-mono" style={{ color: "var(--text-secondary)" }}>
                /pay/{qrPayee.handle}
              </p>
              <p className="mt-1" style={{ color: "var(--text-muted)" }}>
                Anyone paying this link sends funds to a private one-time account so your main balance stays hidden.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Split: Incoming Private Payments & Accountant Access */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="aegis-surface overflow-hidden lg:col-span-7">
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4"
            style={{ borderColor: "var(--border-hairline)" }}
          >
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm font-bold">Incoming Private Payments</h3>
                {isAuditorReadOnlyMode && (
                  <span className="pill-neutral">
                    <Eye className="h-3 w-3" /> Read-Only Audit View
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
                Withdraw received payments to your main wallet with $0 network fees.
              </p>
            </div>
            <select
              value={selectedPayeeHandle}
              onChange={(e) => {
                setSelectedPayeeHandle(e.target.value);
                setScanMatches(null);
                setIsAuditorReadOnlyMode(false);
              }}
              aria-label="Select vendor inbox"
              className="input-field px-2.5 py-1.5 font-mono text-xs"
            >
              {state.payees.map((p) => (
                <option key={p.handle} value={p.handle}>
                  @{p.handle}
                </option>
              ))}
            </select>
          </div>

          <div className="border-b p-4" style={{ borderColor: "var(--border-hairline)" }}>
            <label className="mb-1 block text-xs font-semibold">Withdraw to Wallet Address</label>
            <div className="flex gap-2">
              <input
                value={claimDest}
                onChange={(e) => setClaimDest(e.target.value)}
                disabled={isAuditorReadOnlyMode}
                className="input-field flex-1 px-3 py-1.5 font-mono text-xs"
              />
              <button
                onClick={() => handleScan(false)}
                disabled={scanBusy}
                className="btn-outline shrink-0 px-3 py-1.5 text-xs cursor-pointer"
              >
                {scanBusy ? "Checking..." : isAuditorReadOnlyMode ? "Exit Read-Only" : "Refresh Inbox"}
              </button>
            </div>
          </div>

          {displayedLockers.length === 0 ? (
            <div className="p-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
              No incoming payments for <code className="font-mono">@{selectedPayeeHandle}</code> yet. Send a payment or run a sample bill in Auto-Pay to test.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Amount</th>
                    <th>Private Account</th>
                    <th>Status</th>
                    <th className="text-right">{isAuditorReadOnlyMode ? "Audit Access" : "Withdraw"}</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedLockers.map(({ announcement }) => (
                    <tr key={announcement.id}>
                      <td className="tabular-nums font-mono font-bold">
                        ${announcement.amountTusd8}
                      </td>
                      <td className="font-mono text-xs" style={{ color: "var(--text-muted)" }}>
                        {shortAddr(announcement.stealthAddress)}
                      </td>
                      <td>
                        {announcement.claimed ? (
                          <span className="pill-ok">Withdrawn</span>
                        ) : (
                          <span className="pill-warn">Ready to Withdraw</span>
                        )}
                      </td>
                      <td className="text-right">
                        {isAuditorReadOnlyMode ? (
                          <span className="pill-neutral">View-Only Verified</span>
                        ) : announcement.claimed ? (
                          <a
                            href={announcement.explorerUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs underline"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Receipt <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <button
                            onClick={() => handleClaim(announcement.id, announcement.payeeHandle)}
                            disabled={claimBusyId === announcement.id}
                            className="btn-ink px-3 py-1.5 text-xs cursor-pointer"
                          >
                            {claimBusyId === announcement.id ? "Withdrawing..." : "Withdraw ($0 Fee)"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Accountant Read-Only Access */}
        <div className="aegis-surface p-5 lg:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold">Accountant Read-Only Access</h3>
              <p className="mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
                Let your accountant verify incoming payments for taxes without being able to move money.
              </p>
            </div>
            <button
              onClick={loadDemoAuditorKeys}
              className="btn-outline shrink-0 px-2.5 py-1 text-xs cursor-pointer"
            >
              Fill Sample Pass
            </button>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Read-Only View Pass</label>
              <input
                value={auditorViewKey}
                onChange={(e) => setAuditorViewKey(e.target.value)}
                placeholder="Paste read-only view pass..."
                className="input-field w-full px-3 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Vendor Account ID</label>
              <input
                value={auditorSpendPub}
                onChange={(e) => setAuditorSpendPub(e.target.value)}
                placeholder="Paste vendor account ID..."
                className="input-field w-full px-3 py-1.5 font-mono text-xs"
              />
            </div>

            <button
              onClick={() => handleScan(true)}
              disabled={scanBusy || !auditorViewKey.trim() || !auditorSpendPub.trim()}
              className="btn-ink w-full py-2 text-xs cursor-pointer"
            >
              {scanBusy ? "Checking..." : "Verify Payments (Read-Only)"}
            </button>

            <div className="aegis-well p-3 text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
              <strong style={{ color: "var(--text-primary)" }}>Built for clean taxes:</strong>{" "}
              Your funds are never mixed with strangers&apos; money. Sharing this View Pass proves every payment you received while keeping your funds 100% under your control.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
