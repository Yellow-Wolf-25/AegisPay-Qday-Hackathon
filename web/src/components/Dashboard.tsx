"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bot,
  Shield,
  ShieldAlert,
  Clock,
  CheckCircle2,
  XCircle,
  Power,
  RefreshCw,
  Lock,
  Send,
  ExternalLink,
  AlertTriangle,
  PlusCircle,
  ChevronDown,
  ChevronUp,
  Play,
  Square,
  Timer,
  EyeOff,
} from "lucide-react";
import {
  api,
  ENGINE_URL,
  type CopilotResult,
  type DemoPreset,
  type EngineState,
} from "@/lib/api";
import {
  AEVUM_NETWORK,
  shortAddr,
  switchOrAddAevumNetwork,
  watchTusd8Asset,
} from "@/lib/aevum";
import { Navbar } from "./Navbar";
import { X402Inspector } from "./X402Inspector";
import { StealthInboxPanel } from "./StealthInboxPanel";

type ModeId = "send" | "autopilot" | "controls" | "receive";

interface LiveFeedEvent {
  id: string;
  time: string;
  source: string;
  decision: string;
  summary: string;
}

export function Dashboard() {
  const [darkMode, setDarkMode] = useState(true);
  const [mode, setMode] = useState<ModeId>("send");
  const [state, setState] = useState<EngineState | null>(null);
  const [presets, setPresets] = useState<DemoPreset[]>([]);
  const [offlineErr, setOfflineErr] = useState<string | null>(null);

  // Mode 1: Direct Private Send (Human -> Stealth Locker)
  const [sendHandle, setSendHandle] = useState("acme-cloud");
  const [sendAmount, setSendAmount] = useState("25.00");
  const [sendMemo, setSendMemo] = useState("Freelance milestone payment");
  const [sendBusy, setSendBusy] = useState(false);
  const [sendReceipt, setSendReceipt] = useState<{
    payeeHandle: string;
    payeeDisplayName: string;
    amountDisplay: string;
    stealthAddress: string;
    txHash: string;
    explorerUrl: string;
  } | null>(null);

  // Mode 2: Autonomous AI Auto-Pilot (Scheduled + Live Incoming Bills + Custom Prompt)
  const [streamRunning, setStreamRunning] = useState(false);
  const [streamCountdown, setStreamCountdown] = useState<number | null>(null);
  const [streamStepLabel, setStreamStepLabel] = useState<string>("");
  const [liveFeed, setLiveFeed] = useState<LiveFeedEvent[]>([]);

  // Recurring Scheduler state
  const [schedHandle, setSchedHandle] = useState("acme-cloud");
  const [schedAmount, setSchedAmount] = useState("10.00");
  const [schedSeconds, setSchedSeconds] = useState(6);
  const [schedActive, setSchedActive] = useState(false);
  const [schedTicksLeft, setSchedTicksLeft] = useState(0);
  const schedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamCancelRef = useRef(false);

  // Optional Custom AI Prompt
  const [invoiceText, setInvoiceText] = useState("");
  const [busyCopilot, setBusyCopilot] = useState(false);
  const [copilotResult, setCopilotResult] = useState<CopilotResult | null>(null);

  // Mode 3: Limits form state
  const [perTx, setPerTx] = useState("50.00");
  const [totalBudget, setTotalBudget] = useState("200.00");
  const [expiryHours, setExpiryHours] = useState(24);
  const [requireCop, setRequireCop] = useState(true);
  const [policyBusy, setPolicyBusy] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const toggleTheme = () => {
    setDarkMode((prev) => {
      const next = !prev;
      if (typeof document !== "undefined") {
        document.documentElement.classList.toggle("dark", next);
      }
      return next;
    });
  };

  const refresh = useCallback(async () => {
    try {
      const [st, pr] = await Promise.all([api.getState(), api.getPresets()]);
      setState(st);
      setPresets(pr);
      setOfflineErr(null);
      setPerTx(st.session.perTxLimitDisplay);
      setTotalBudget(st.session.totalLimitDisplay);
      setRequireCop(st.session.requireVerifiedPayee);
    } catch {
      setOfflineErr(
        `Backend offline (${ENGINE_URL}). Start it with: cargo run --manifest-path rust-engine\\Cargo.toml`
      );
    }
  }, []);

  useEffect(() => {
    refresh();
    return () => {
      streamCancelRef.current = true;
      if (schedTimerRef.current) clearInterval(schedTimerRef.current);
    };
  }, [refresh]);

  function pushFeed(source: string, res: CopilotResult) {
    setLiveFeed((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        time: new Date().toLocaleTimeString(),
        source,
        decision: res.decision,
        summary: res.summary,
      },
      ...prev.slice(0, 9),
    ]);
  }

  async function handleDirectPrivateSend(e: React.FormEvent) {
    e.preventDefault();
    setSendBusy(true);
    setBanner(null);
    setSendReceipt(null);
    try {
      const res = await api.sendPrivately({
        payeeHandle: sendHandle,
        amountTusd8: sendAmount,
        memo: sendMemo,
      });
      setSendReceipt(res);
      await refresh();
    } catch (err: unknown) {
      setBanner((err as Error).message);
    } finally {
      setSendBusy(false);
    }
  }

  async function runCopilot(textOverride?: string, sourceLabel = "Manual AI Prompt") {
    const input = (textOverride ?? invoiceText).trim();
    if (!input) return;
    if (textOverride) setInvoiceText(textOverride);
    setBusyCopilot(true);
    setBanner(null);
    try {
      const res = await api.processInvoice(input);
      setCopilotResult(res);
      pushFeed(sourceLabel, res);
      await refresh();
    } catch (e: unknown) {
      setBanner((e as Error).message);
    } finally {
      setBusyCopilot(false);
    }
  }

  // Hands-free Autonomous Incoming Bill Watcher (fires every 4 seconds automatically!)
  async function startIncomingBillAutoPilot() {
    if (streamRunning || presets.length === 0) return;
    streamCancelRef.current = false;
    setStreamRunning(true);
    setBanner(null);

    for (let i = 0; i < presets.length; i++) {
      if (streamCancelRef.current) break;
      const p = presets[i];
      setStreamStepLabel(`Incoming Bill ${i + 1}/3: ${p.label}`);

      // Visible 4-second countdown so user watches it act hands-free
      for (let sec = 4; sec >= 1; sec--) {
        if (streamCancelRef.current) break;
        setStreamCountdown(sec);
        await new Promise((r) => setTimeout(r, 1000));
      }
      if (streamCancelRef.current) break;

      setStreamCountdown(0);
      await runCopilot(p.invoiceText, `Auto-Pilot (Bill ${i + 1}/3)`);
    }

    setStreamRunning(false);
    setStreamCountdown(null);
    setStreamStepLabel("");
  }

  function stopIncomingBillAutoPilot() {
    streamCancelRef.current = true;
    setStreamRunning(false);
    setStreamCountdown(null);
    setStreamStepLabel("");
  }

  // Real Scheduled Recurring Auto-Pay Rule (runs hands-free every N seconds until stopped or Kill Switch!)
  function toggleScheduledAutoPay() {
    if (schedActive) {
      if (schedTimerRef.current) clearInterval(schedTimerRef.current);
      schedTimerRef.current = null;
      setSchedActive(false);
      setSchedTicksLeft(0);
      return;
    }

    const intervalSec = Math.max(4, Number(schedSeconds) || 6);
    setSchedActive(true);
    setSchedTicksLeft(intervalSec);

    let remaining = intervalSec;
    schedTimerRef.current = setInterval(async () => {
      remaining -= 1;
      if (remaining <= 0) {
        remaining = intervalSec;
        setSchedTicksLeft(intervalSec);
        const invoice = `INVOICE #INV-AUTO-${Date.now().toString().slice(-4)}\nVendor: ${schedHandle}\nAmount Due: ${schedAmount} tUSD8\nMemo: Automated scheduled payment every ${intervalSec}s`;
        try {
          const res = await api.processInvoice(invoice);
          setCopilotResult(res);
          pushFeed(`Scheduled Rule (Every ${intervalSec}s)`, res);
          await refresh();
          if (res.decision === "BLOCKED_BY_POLICY_VAULT") {
            // Stop scheduler cleanly if Kill Switch or budget cap hit
            if (schedTimerRef.current) clearInterval(schedTimerRef.current);
            schedTimerRef.current = null;
            setSchedActive(false);
            setSchedTicksLeft(0);
          }
        } catch {
          if (schedTimerRef.current) clearInterval(schedTimerRef.current);
          schedTimerRef.current = null;
          setSchedActive(false);
        }
      } else {
        setSchedTicksLeft(remaining);
      }
    }, 1000);
  }

  async function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    setPolicyBusy(true);
    setBanner(null);
    try {
      await api.updatePolicy({
        perTxLimit: perTx,
        totalLimit: totalBudget,
        expiryHours,
        requireVerifiedPayee: requireCop,
      });
      await refresh();
      setBanner("Saved! Your AI spending limits are updated.");
    } catch (e: unknown) {
      setBanner((e as Error).message);
    } finally {
      setPolicyBusy(false);
    }
  }

  async function handleKillSwitch() {
    setPolicyBusy(true);
    try {
      await api.triggerKillSwitch();
      await refresh();
      setBanner("AI STOPPED! The Kill Switch revoked the AI's key. Any running Auto-Pilot will now be blocked on-chain.");
    } finally {
      setPolicyBusy(false);
    }
  }

  async function handleResetSession() {
    setPolicyBusy(true);
    try {
      await api.resetSession();
      await refresh();
      setBanner("AI turned back ON with a fresh 24-hour spending session.");
    } finally {
      setPolicyBusy(false);
    }
  }

  async function handleApprove(id: number) {
    await api.approveQueued(id);
    await refresh();
    setBanner(`Approved bill #${id} — paid privately to vendor's secret locker.`);
  }

  async function handleReject(id: number) {
    await api.rejectQueued(id);
    await refresh();
    setBanner(`Rejected bill #${id} — no money was sent.`);
  }

  async function handleAddAevum() {
    try {
      await switchOrAddAevumNetwork();
      setBanner("Added QDay Aevum Testnet (Chain 44005) to your wallet!");
    } catch (e: unknown) {
      setBanner((e as Error).message);
    }
  }

  async function handleAddTusd8() {
    try {
      await watchTusd8Asset();
    } catch (e: unknown) {
      setBanner((e as Error).message);
    }
  }

  const pendingItems = state?.queue.filter((q) => q.status === "PENDING") ?? [];

  return (
    <div className="min-h-screen pb-16">
      <Navbar
        darkMode={darkMode}
        onToggleTheme={toggleTheme}
        sessionRevoked={state?.session.revoked ?? false}
      />

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {offlineErr && (
          <div
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-xs font-bold"
            style={{
              backgroundColor: "var(--danger-bg)",
              borderColor: "var(--danger-border)",
              color: "var(--danger-text)",
            }}
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {offlineErr}
            </span>
            <button
              onClick={refresh}
              className="rounded-lg bg-black px-3 py-1.5 text-xs font-bold text-[#e5ff00] cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {banner && (
          <div
            className="mb-5 flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-bold"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--bg-accent)",
            }}
          >
            <span>{banner}</span>
            <button onClick={() => setBanner(null)} className="underline cursor-pointer">
              Close
            </button>
          </div>
        )}

        {/* COMPACT STATUS BAR */}
        {state && (
          <div className="aegis-card mb-6 flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <p className="text-[11px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                  Your Vault Balance
                </p>
                <p className="text-xl font-black">
                  ${state.vaultBalanceDisplay}{" "}
                  <span className="text-xs font-bold" style={{ color: "var(--text-muted)" }}>
                    tUSD8
                  </span>
                </p>
              </div>

              <div className="h-8 w-px" style={{ backgroundColor: "var(--border-subtle)" }} />

              <div>
                <p className="text-[11px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                  AI Auto-Pay Cap
                </p>
                <p className="text-sm font-extrabold">
                  ${state.session.perTxLimitDisplay} / bill{" "}
                  <span className="font-normal" style={{ color: "var(--text-muted)" }}>
                    (${state.session.remainingDisplay} left)
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {state.session.revoked ? (
                <button
                  onClick={handleResetSession}
                  disabled={policyBusy}
                  className="aegis-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Turn AI Back ON
                </button>
              ) : (
                <button
                  onClick={handleKillSwitch}
                  disabled={policyBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-black bg-[#ff2e4c] px-3.5 py-2 text-xs font-black text-white transition hover:opacity-90 cursor-pointer"
                >
                  <Power className="h-3.5 w-3.5" />
                  Stop AI (Kill Switch)
                </button>
              )}
            </div>
          </div>
        )}

        {/* CLEAN 4-MODE SWITCHER */}
        <div className="mb-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {(
            [
              {
                id: "send",
                title: "1. Send Privately",
                sub: "Direct stealth pay (no AI)",
                icon: EyeOff,
              },
              {
                id: "autopilot",
                title: "2. AI Auto-Pilot",
                sub: "Hands-free bills & timers",
                icon: Bot,
              },
              {
                id: "controls",
                title: `3. Approvals${pendingItems.length ? ` (${pendingItems.length})` : ""}`,
                sub: "Big bills & AI limits",
                icon: Shield,
              },
              {
                id: "receive",
                title: "4. Receive Privately",
                sub: "Claim lockers & pay links",
                icon: Lock,
              },
            ] as const
          ).map(({ id, title, sub, icon: Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                onClick={() => setMode(id)}
                className="flex flex-col items-start rounded-2xl border-[1.5px] p-3.5 text-left transition cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--bg-accent)" : "var(--bg-surface)",
                  color: active ? "#09090b" : "var(--text-primary)",
                  borderColor: active ? "#09090b" : "var(--border-subtle)",
                }}
              >
                <div className="flex items-center gap-2 text-xs font-black">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{title}</span>
                </div>
                <p
                  className="mt-0.5 text-[11px] font-medium"
                  style={{ opacity: active ? 0.8 : 0.65 }}
                >
                  {sub}
                </p>
              </button>
            );
          })}
        </div>

        {/* ================================================================= */}
        {/* MODE 1: SEND PRIVATELY (DIRECT HUMAN PRIVATE PAYMENT — NO AI!)    */}
        {/* ================================================================= */}
        {mode === "send" && state && (
          <div className="grid gap-6 lg:grid-cols-12">
            <form onSubmit={handleDirectPrivateSend} className="aegis-card space-y-4 p-6 lg:col-span-7">
              <div>
                <h1 className="flex items-center gap-2 text-lg font-black">
                  <EyeOff className="h-5 w-5" />
                  Send Money Privately (Direct — No AI Needed)
                </h1>
                <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
                  Pay any verified person or vendor directly. Money drops into a brand-new secret stealth locker so nobody can stalk their wallet or balance. <strong>Fee: $0.00.</strong>
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold">Who are you paying?</label>
                <select
                  value={sendHandle}
                  onChange={(e) => setSendHandle(e.target.value)}
                  className="aegis-input w-full px-3.5 py-2.5 text-sm font-bold"
                >
                  {state.payees.map((p) => (
                    <option key={p.handle} value={p.handle}>
                      @{p.handle} — {p.displayName} (Verified)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold">Amount (tUSD8)</label>
                  <input
                    value={sendAmount}
                    onChange={(e) => setSendAmount(e.target.value)}
                    placeholder="25.00"
                    className="aegis-input w-full px-3.5 py-2.5 font-mono text-lg font-black"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">Note / Memo</label>
                  <input
                    value={sendMemo}
                    onChange={(e) => setSendMemo(e.target.value)}
                    placeholder="What is this payment for?"
                    className="aegis-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={sendBusy}
                className="aegis-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm cursor-pointer"
              >
                <Send className="h-4 w-4" />
                {sendBusy ? "Creating 1-Time Stealth Locker..." : `Send $${sendAmount} Privately ($0 Fee)`}
              </button>
            </form>

            {/* Right: Receipt / Explanation */}
            <div className="aegis-card flex flex-col justify-between p-6 lg:col-span-5">
              {sendReceipt ? (
                <div
                  className="rounded-2xl border p-4 space-y-2"
                  style={{
                    backgroundColor: "var(--success-bg)",
                    borderColor: "var(--success-border)",
                    color: "var(--success-text)",
                  }}
                >
                  <p className="flex items-center gap-2 text-base font-black">
                    <CheckCircle2 className="h-5 w-5" /> Sent Privately!
                  </p>
                  <p className="text-xs font-semibold">
                    Sent <strong>{sendReceipt.amountDisplay}</strong> to{" "}
                    <strong>{sendReceipt.payeeDisplayName}</strong> (@{sendReceipt.payeeHandle}).
                  </p>
                  <p className="font-mono text-[11px] break-all">
                    1-Time Secret Locker: {sendReceipt.stealthAddress}
                  </p>
                  <div className="pt-2 flex flex-wrap gap-2">
                    <button
                      onClick={() => setMode("receive")}
                      className="aegis-btn-primary rounded-lg px-3 py-1.5 text-xs cursor-pointer"
                    >
                      Claim in Receiver Inbox →
                    </button>
                    <a
                      href={sendReceipt.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold underline"
                    >
                      Explorer <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <h2 className="text-sm font-black">How Direct Private Send Works</h2>
                  <ol className="space-y-2 text-xs" style={{ color: "var(--text-muted)" }}>
                    <li>
                      <strong>1.</strong> You pick a verified vendor handle (like <code>@acme-cloud</code>).
                    </li>
                    <li>
                      <strong>2.</strong> AegisPay generates a brand-new one-time stealth address using secp256k1 math.
                    </li>
                    <li>
                      <strong>3.</strong> Nobody on the blockchain can link this transfer to the receiver’s real wallet or see their total savings!
                    </li>
                  </ol>
                </div>
              )}

              <div
                className="mt-4 rounded-xl border p-3.5 text-xs"
                style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
              >
                <p className="font-bold">Want hands-free automatic payments instead?</p>
                <p className="mt-1" style={{ color: "var(--text-muted)" }}>
                  Switch to <strong>2. AI Auto-Pilot</strong> to pay incoming bills automatically or schedule recurring payouts every few seconds!
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* MODE 2: TRUE AUTONOMOUS AI AUTO-PILOT (HANDS-FREE + TIMERS!)      */}
        {/* ================================================================= */}
        {mode === "autopilot" && (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              {/* CARD A: Hands-Free Incoming Bill Auto-Pilot (4-Second Live Stream) */}
              <div className="aegis-card flex flex-col justify-between p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-base font-black">
                      <Bot className="h-5 w-5" />
                      Hands-Free Incoming Bill Auto-Pilot
                    </h2>
                    <span className="rounded-full bg-[#e5ff00] px-2.5 py-0.5 text-[10px] font-black text-black">
                      NO TYPING NEEDED
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                    This is the <strong>real point of agentic payments</strong>: when vendor bills arrive automatically (from email, webhooks, or APIs), the AI handles them while you sleep — paying safe bills, pausing big bills, and blocking hacker scams.
                  </p>

                  {streamRunning && (
                    <div
                      className="mt-4 rounded-xl border p-3.5 text-xs font-bold"
                      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--bg-accent)" }}
                    >
                      <p>{streamStepLabel}</p>
                      <p className="mt-1 font-mono text-sm font-black">
                        {streamCountdown && streamCountdown > 0
                          ? `AI acting automatically in ${streamCountdown}s...`
                          : "Executing x402 + PolicyVault checks..."}
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-5">
                  {streamRunning ? (
                    <button
                      onClick={stopIncomingBillAutoPilot}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-black bg-[#ff2e4c] py-3 text-xs font-black text-white cursor-pointer"
                    >
                      <Square className="h-4 w-4" /> Stop Auto-Pilot Stream
                    </button>
                  ) : (
                    <button
                      onClick={startIncomingBillAutoPilot}
                      className="aegis-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm cursor-pointer"
                    >
                      <Play className="h-4 w-4" />
                      Start Auto-Pilot (Bills Arrive Every 4s)
                    </button>
                  )}
                </div>
              </div>

              {/* CARD B: Scheduled Recurring Auto-Pay Timer */}
              <div className="aegis-card flex flex-col justify-between p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-base font-black">
                      <Timer className="h-5 w-5" />
                      Scheduled Auto-Pay Rule
                    </h2>
                    {schedActive && (
                      <span className="rounded-full bg-emerald-500 px-2.5 py-0.5 font-mono text-[10px] font-black text-black">
                        NEXT IN {schedTicksLeft}s
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs" style={{ color: "var(--text-muted)" }}>
                    Like automatic monthly rent/server bills — sped up to seconds so you can watch it pay automatically (and stop the instant you hit the Kill Switch!).
                  </p>

                  <div className="mt-4 grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold">Vendor</label>
                      <select
                        value={schedHandle}
                        onChange={(e) => setSchedHandle(e.target.value)}
                        disabled={schedActive}
                        className="aegis-input w-full px-2.5 py-2 text-xs font-bold"
                      >
                        {(state?.payees || []).map((p) => (
                          <option key={p.handle} value={p.handle}>
                            @{p.handle}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold">Amount ($)</label>
                      <input
                        value={schedAmount}
                        onChange={(e) => setSchedAmount(e.target.value)}
                        disabled={schedActive}
                        className="aegis-input w-full px-2.5 py-2 font-mono text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold">Every (sec)</label>
                      <input
                        type="number"
                        min={4}
                        max={60}
                        value={schedSeconds}
                        onChange={(e) => setSchedSeconds(Number(e.target.value))}
                        disabled={schedActive}
                        className="aegis-input w-full px-2.5 py-2 font-mono text-xs font-bold"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-5">
                  <button
                    onClick={toggleScheduledAutoPay}
                    className={
                      schedActive
                        ? "flex w-full items-center justify-center gap-2 rounded-xl border border-black bg-[#ff2e4c] py-3 text-xs font-black text-white cursor-pointer"
                        : "aegis-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm cursor-pointer"
                    }
                  >
                    {schedActive ? (
                      <>
                        <Square className="h-4 w-4" /> Pause Scheduled Auto-Pay
                      </>
                    ) : (
                      <>
                        <Timer className="h-4 w-4" /> Turn ON Auto-Pay (Every {schedSeconds}s)
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* LIVE AUTO-PILOT FEED */}
            {liveFeed.length > 0 && (
              <div className="aegis-card p-5">
                <h3 className="text-sm font-black">Live Autonomous Agent Feed</h3>
                <div className="mt-3 space-y-2">
                  {liveFeed.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-col justify-between gap-2 rounded-xl border p-3 text-xs sm:flex-row sm:items-center"
                      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
                    >
                      <div>
                        <span className="font-mono text-[10px]" style={{ color: "var(--text-muted)" }}>
                          [{ev.time}] {ev.source} ·{" "}
                        </span>
                        <span className="font-bold">{ev.summary}</span>
                      </div>
                      <span
                        className="shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-black"
                        style={{
                          backgroundColor:
                            ev.decision === "AUTO_PAID"
                              ? "#10b981"
                              : ev.decision === "QUEUED_FOR_APPROVAL"
                              ? "#f59e0b"
                              : "#e11d48",
                          color: "#ffffff",
                        }}
                      >
                        {ev.decision.replaceAll("_", " ")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* LATEST RESULT + COLLAPSIBLE X402 TECHNICAL PROOF */}
            {copilotResult && (
              <div className="aegis-card p-5">
                <div
                  className="rounded-2xl border-[1.5px] p-4"
                  style={{
                    backgroundColor:
                      copilotResult.decision === "AUTO_PAID"
                        ? "var(--success-bg)"
                        : copilotResult.decision === "QUEUED_FOR_APPROVAL"
                        ? "var(--warn-bg)"
                        : "var(--danger-bg)",
                    borderColor:
                      copilotResult.decision === "AUTO_PAID"
                        ? "var(--success-border)"
                        : copilotResult.decision === "QUEUED_FOR_APPROVAL"
                        ? "var(--warn-border)"
                        : "var(--danger-border)",
                    color:
                      copilotResult.decision === "AUTO_PAID"
                        ? "var(--success-text)"
                        : copilotResult.decision === "QUEUED_FOR_APPROVAL"
                        ? "var(--warn-text)"
                        : "var(--danger-text)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-black">
                      {copilotResult.decision === "AUTO_PAID" && <CheckCircle2 className="h-5 w-5" />}
                      {copilotResult.decision === "QUEUED_FOR_APPROVAL" && <Clock className="h-5 w-5" />}
                      {copilotResult.decision === "BLOCKED_BY_POLICY_VAULT" && <ShieldAlert className="h-5 w-5" />}
                      Latest Agent Action: {copilotResult.decision.replaceAll("_", " ")}
                    </span>
                    <span className="rounded bg-black/80 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                      {copilotResult.parsed.parserSource}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold">{copilotResult.summary}</p>
                </div>

                {copilotResult.x402Trace && <X402Inspector trace={copilotResult.x402Trace} />}
              </div>
            )}

            {/* OPTIONAL MANUAL INVOICE / GEMINI PROMPT TESTER */}
            <div className="aegis-card p-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black">Test Custom Invoice / Gemini Prompt (Optional)</h3>
                {state?.aiMode && (
                  <span
                    className="rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-extrabold uppercase"
                    style={{
                      backgroundColor:
                        state.aiMode === "gemini-llm" ? "var(--success-bg)" : "var(--bg-elevated)",
                      color:
                        state.aiMode === "gemini-llm" ? "var(--success-text)" : "var(--text-muted)",
                      borderColor:
                        state.aiMode === "gemini-llm" ? "var(--success-border)" : "var(--border-subtle)",
                    }}
                  >
                    AI: {state.aiMode === "gemini-llm" ? "Gemini Live" : "Local Parser"}
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  value={invoiceText}
                  onChange={(e) => setInvoiceText(e.target.value)}
                  placeholder='Paste any messy email or type: "Pay acme-cloud $22.50 for QDay servers"'
                  className="aegis-input flex-1 px-3.5 py-2.5 text-sm"
                />
                <button
                  onClick={() => runCopilot(undefined, "Custom Prompt")}
                  disabled={busyCopilot || !invoiceText.trim()}
                  className="aegis-btn-primary shrink-0 rounded-xl px-5 py-2.5 text-xs cursor-pointer"
                >
                  {busyCopilot ? "Processing..." : "Run AI Now"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* MODE 3: APPROVALS, SPENDING LIMITS & TESTNET SETUP                */}
        {/* ================================================================= */}
        {mode === "controls" && state && (
          <div className="space-y-6">
            <div className="aegis-card p-6">
              <h2 className="text-base font-black">Bills Waiting for Your Approval</h2>
              <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
                Any bill above your ${state.session.perTxLimitDisplay} AI limit pauses here so you stay in control.
              </p>

              {state.queue.length === 0 ? (
                <div
                  className="mt-4 rounded-xl border border-dashed p-6 text-center text-xs"
                  style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
                >
                  No big bills waiting right now. Run the 4-second Auto-Pilot in Tab 2 to see a $120 bill pause here!
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {state.queue.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
                      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-black">${item.amountDisplay}</span>
                          <span className="font-mono text-xs font-bold">→ @{item.payeeHandle}</span>
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-black"
                            style={{
                              backgroundColor:
                                item.status === "PENDING"
                                  ? "#e5ff00"
                                  : item.status === "APPROVED"
                                  ? "var(--success-bg)"
                                  : "var(--danger-bg)",
                              color:
                                item.status === "PENDING"
                                  ? "#09090b"
                                  : item.status === "APPROVED"
                                  ? "var(--success-text)"
                                  : "var(--danger-text)",
                            }}
                          >
                            {item.status}
                          </span>
                        </div>
                        <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
                          {item.memo} · {item.reason}
                        </p>
                      </div>

                      {item.status === "PENDING" && (
                        <div className="flex shrink-0 gap-2">
                          <button
                            onClick={() => handleReject(item.id)}
                            className="inline-flex items-center gap-1 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer"
                            style={{
                              backgroundColor: "var(--danger-bg)",
                              borderColor: "var(--danger-border)",
                              color: "var(--danger-text)",
                            }}
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                          <button
                            onClick={() => handleApprove(item.id)}
                            className="aegis-btn-primary inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Pay
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <form onSubmit={handleSavePolicy} className="aegis-card space-y-4 p-6 lg:col-span-7">
                <h2 className="text-base font-black">AI Spending Rules</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold">Max AI Can Pay Per Bill (tUSD8)</label>
                    <input
                      value={perTx}
                      onChange={(e) => setPerTx(e.target.value)}
                      className="aegis-input w-full px-3 py-2 font-mono text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold">Total Daily AI Budget (tUSD8)</label>
                    <input
                      value={totalBudget}
                      onChange={(e) => setTotalBudget(e.target.value)}
                      className="aegis-input w-full px-3 py-2 font-mono text-sm font-bold"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold">Auto-Expire After (Hours)</label>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={expiryHours}
                      onChange={(e) => setExpiryHours(Number(e.target.value))}
                      className="aegis-input w-full px-3 py-2 font-mono text-sm font-bold"
                    />
                  </div>
                  <div className="flex items-end">
                    <label
                      className="flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer"
                      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
                    >
                      <span>Verified Vendors Only</span>
                      <input
                        type="checkbox"
                        checked={requireCop}
                        onChange={(e) => setRequireCop(e.target.checked)}
                        className="h-4 w-4 accent-[#e5ff00]"
                      />
                    </label>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={policyBusy}
                  className="aegis-btn-primary w-full rounded-xl py-2.5 text-sm cursor-pointer"
                >
                  {policyBusy ? "Saving..." : "Save Spending Rules"}
                </button>
              </form>

              <div className="aegis-card flex flex-col justify-between p-6 lg:col-span-5">
                <div>
                  <h2 className="text-base font-black">QDay Testnet Setup</h2>
                  <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
                    Add QDay Aevum (44005) and claim free test tokens in MetaMask/Rabby.
                  </p>
                  <div className="mt-4 space-y-2">
                    <button
                      onClick={handleAddAevum}
                      className="flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold cursor-pointer"
                      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
                    >
                      <span>Add QDay Aevum Network (44005)</span>
                      <PlusCircle className="h-4 w-4" />
                    </button>
                    <button
                      onClick={handleAddTusd8}
                      className="flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold cursor-pointer"
                      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
                    >
                      <span>Add tUSD8 Stablecoin to Wallet</span>
                      <PlusCircle className="h-4 w-4" />
                    </button>
                    <a
                      href={AEVUM_NETWORK.faucetUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold"
                      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
                    >
                      <span>Claim Free Test Coins (Faucet)</span>
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </div>
                </div>

                <p className="mt-4 font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
                  AI Session Key: {shortAddr(state.session.signer)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* MODE 4: RECEIVE PRIVATELY (STEALTH INBOX + COLLAPSIBLE HISTORY)   */}
        {/* ================================================================= */}
        {mode === "receive" && state && (
          <div className="space-y-6">
            <StealthInboxPanel state={state} onRefresh={refresh} />

            <div className="aegis-card overflow-hidden">
              <button
                onClick={() => setShowActivity(!showActivity)}
                className="flex w-full items-center justify-between p-5 text-left text-sm font-black cursor-pointer"
              >
                <span>Full Activity &amp; Security Log ({state.auditLog.length} events)</span>
                {showActivity ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {showActivity && (
                <div className="space-y-2.5 border-t p-5" style={{ borderColor: "var(--border-subtle)" }}>
                  {state.auditLog.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-col justify-between gap-2 rounded-xl border p-3.5 sm:flex-row sm:items-center"
                      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
                    >
                      <div>
                        <p className="text-xs font-extrabold">{entry.title}</p>
                        <p className="mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
                          {entry.detail}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="font-mono text-xs font-bold">{entry.amountDisplay}</span>
                        {entry.explorerUrl && (
                          <a
                            href={entry.explorerUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[11px] underline"
                          >
                            Explorer <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
