const CONFIGURED_ENV_URL = process.env.NEXT_PUBLIC_ENGINE_URL || "";

function isUsableExternalEngine(url: string): boolean {
  if (!url) return false;
  if (url.includes("aegispay-rust-engine.onrender.com")) return false;
  return true;
}

export const ENGINE_URL = isUsableExternalEngine(CONFIGURED_ENV_URL)
  ? CONFIGURED_ENV_URL
  : "/api";

export function resolveEngineBaseUrl(): string {
  if (isUsableExternalEngine(CONFIGURED_ENV_URL)) {
    return CONFIGURED_ENV_URL;
  }
  if (typeof window !== "undefined") {
    return "";
  }
  return process.env.ENGINE_INTERNAL_URL || "http://127.0.0.1:3000";
}

export function humanizeCopy(text: string): string {
  if (!text) return text;
  return text
    .replace(/SECURITY INTERCEPT \(([^)]+)\):/gi, "Blocked safely:")
    .replace(/PromptInjectionQuarantined/g, "suspicious hidden instructions")
    .replace(/UnverifiedPayee/g, "unapproved vendor")
    .replace(/PayeeNotVerified/g, "unapproved vendor")
    .replace(/DuplicateInvoice/g, "duplicate bill already paid")
    .replace(/SessionRevoked/g, "auto-pay is paused")
    .replace(/SessionExpired/g, "auto-pay session expired")
    .replace(/ExceedsPerTxLimit/g, "above per-bill limit")
    .replace(/ExceedsTotalSessionBudget/g, "above daily allowance")
    .replace(/non-custodial ERC-5564 stealth meta-address/gi, "private receiving account")
    .replace(/ERC-5564 stealth/gi, "private one-time")
    .replace(/one-time stealth locker/gi, "private one-time account")
    .replace(/1-time stealth locker/gi, "private one-time account")
    .replace(/stealth locker/gi, "private account")
    .replace(/stealth address/gi, "private one-time account")
    .replace(/via x402/gi, "automatically")
    // Word-bounded so hex strings like 0x402a... are never mangled
    .replace(/\bx402\b/gi, "Auto-Pay")
    .replace(/EIP-712/gi, "spending rule")
    .replace(/PolicyVault/gi, "Smart Vault")
    .replace(/Confirmation of Payee/gi, "Approved Vendor check")
    .replace(/\btUSD8\b/g, "USD");
}

export interface SessionState {
  signer: string;
  perTxLimitDisplay: string;
  totalLimitDisplay: string;
  spentDisplay: string;
  remainingDisplay: string;
  expiresAt: number;
  requireVerifiedPayee: boolean;
  active: boolean;
  revoked: boolean;
}

export interface StealthKeyBundle {
  spendingPrivKey: string;
  spendingPubKey: string;
  viewingPrivKey: string;
  viewingPubKey: string;
  spendingAddress: string;
}

export interface PayeeRecord {
  handle: string;
  handleHash: string;
  displayName: string;
  payoutAddress: string;
  spendingPubKey: string;
  viewingPubKey: string;
  verified: boolean;
  active: boolean;
  isSandboxDemo: boolean;
  demoViewingPrivKey?: string;
  demoSpendingPrivKey?: string;
}

export interface StealthAnnouncement {
  id: string;
  stealthAddress: string;
  ephemeralPubKey: string;
  metadata: string;
  amountTusd8: string;
  invoiceRef: string;
  payeeHandle: string;
  txHash: string;
  isLiveTx: boolean;
  explorerUrl: string;
  timestamp: number;
  claimed: boolean;
}

export interface QueuedItem {
  id: number;
  payeeHandle: string;
  payeeDisplayName: string;
  recipient: string;
  amountDisplay: string;
  invoiceRef: string;
  memo: string;
  isStealth: boolean;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: number;
  txHash?: string;
  isLiveTx?: boolean;
  explorerUrl?: string;
}

export interface AuditEntry {
  id: string;
  timestamp: number;
  eventType: string;
  severity: "success" | "warning" | "danger" | "info";
  title: string;
  detail: string;
  payeeHandle: string;
  amountDisplay: string;
  txHash?: string;
  isLiveTx?: boolean;
  explorerUrl?: string;
  explorerLabel?: string;
}

export interface EngineState {
  chainId: number;
  tusd8Address: string;
  policyVaultAddress: string;
  payeeRegistryAddress?: string;
  stealthAnnouncerAddress?: string;
  liveChainMode?: boolean;
  aiMode?: string;
  vaultBalanceUnits: string;
  vaultBalanceDisplay: string;
  session: SessionState;
  payees: PayeeRecord[];
  announcements: StealthAnnouncement[];
  queue: QueuedItem[];
  auditLog: AuditEntry[];
}

export interface LiveChainTelemetry {
  chainId: number;
  rpcReachable: boolean;
  blockNumber: number | null;
  onChainVaultBalanceUnits: string | null;
  onChainVaultBalanceDisplay: string | null;
  onChainPayeeCount: number | null;
  onChainAnnouncementCount: number | null;
  liveBroadcasterArmed: boolean;
  policyVaultExplorerUrl: string;
  payeeRegistryExplorerUrl: string;
  stealthAnnouncerExplorerUrl: string;
}

export interface DemoPreset {
  id: string;
  label: string;
  badge: string;
  description: string;
  invoiceText: string;
}

export interface X402Trace {
  step1HttpStatus: number;
  step1HeaderPaymentRequiredB64: string;
  step1Requirement: Record<string, unknown>;
  step2HeaderXPaymentB64: string;
  step2SignedPayload: Record<string, unknown>;
  step3HttpStatus: number;
  step3HeaderPaymentResponseB64?: string;
  step3Settlement?: {
    success: boolean;
    scheme: string;
    network: string;
    txHash: string;
    isLiveOnChain?: boolean;
    explorerUrl: string;
    recipientStealthAddress: string;
    amountDisplay: string;
    settledVia: string;
    gasSponsoredByOperator: boolean;
  };
  step3ErrorCode?: string;
  step3ErrorMessage?: string;
}

export interface CopilotResult {
  decision: "AUTO_PAID" | "QUEUED_FOR_APPROVAL" | "BLOCKED_BY_POLICY_VAULT";
  summary: string;
  parsed: {
    payeeHandle: string;
    amountTusd8: string;
    invoiceId: string;
    invoiceRefHash: string;
    memo: string;
    promptInjectionDetected: boolean;
    injectionSignals: string[];
    parserSource: string;
  };
  x402Trace?: X402Trace;
  queuedItem?: QueuedItem;
  recommendKillSwitch: boolean;
}

export interface ScannedStealthMatch {
  announcement: StealthAnnouncement;
  sharedSecretHash: string;
  auditorReadableOnly: boolean;
}

const LOCAL_STEALTH_VAULT_KEY = "aegispay-local-stealth-keys-v1";
// Stored in localStorage so cross-tab payment links (/pay/nova-studio) share state seamlessly!
const STATE_TOKEN_STORAGE_KEY = "aegispay-state-token-v2";

export function saveLocalStealthKeys(handle: string, bundle: StealthKeyBundle): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(LOCAL_STEALTH_VAULT_KEY);
    const map: Record<string, StealthKeyBundle> = raw ? JSON.parse(raw) : {};
    map[handle.toLowerCase()] = bundle;
    window.localStorage.setItem(LOCAL_STEALTH_VAULT_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getLocalStealthKeys(handle: string): StealthKeyBundle | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_STEALTH_VAULT_KEY);
    if (!raw) return null;
    const map: Record<string, StealthKeyBundle> = JSON.parse(raw);
    return map[handle.toLowerCase()] ?? null;
  } catch {
    return null;
  }
}

function getSavedStateToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(STATE_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeStateToken(token: string | null): void {
  if (!token || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STATE_TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage errors
  }
}

// Serialize stateful calls through an async mutex so recurring timers & rapid clicks never overwrite state
let stateCallChain: Promise<unknown> = Promise.resolve();

function enqueueStateful<T>(fn: () => Promise<T>): Promise<T> {
  const next = stateCallChain.then(fn, fn);
  stateCallChain = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

async function rawFetchJson<T>(
  path: string,
  options: { method?: "GET" | "POST"; bodyObj?: Record<string, unknown>; stateful?: boolean } = {}
): Promise<T> {
  const base = resolveEngineBaseUrl();
  const method = options.method || "GET";
  const headers: Record<string, string> = {};
  let bodyStr: string | undefined;

  if (method === "POST") {
    headers["Content-Type"] = "application/json";
    const payload: Record<string, unknown> = { ...(options.bodyObj || {}) };
    if (options.stateful !== false) {
      const tok = getSavedStateToken();
      if (tok) payload._stateToken = tok;
    }
    bodyStr = JSON.stringify(payload);
  }

  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: bodyStr,
      cache: "no-store",
    });
  } catch {
    if (base !== "") {
      res = await fetch(path, {
        method,
        headers,
        body: bodyStr,
        cache: "no-store",
      });
    } else {
      throw new Error("Network request failed.");
    }
  }

  const data = await res.json();
  if (data && typeof data === "object" && !Array.isArray(data) && typeof data._stateToken === "string") {
    storeStateToken(data._stateToken);
  }

  if (!res.ok) {
    // If an old/rotated state token failed HMAC after a redeploy, clear it once so next load recovers cleanly
    if (typeof data?.error === "string" && data.error.includes("session state")) {
      try {
        window.localStorage.removeItem(STATE_TOKEN_STORAGE_KEY);
      } catch {}
    }
    throw new Error(humanizeCopy(data.error || data.message || `Request failed (${res.status})`));
  }
  return data as T;
}

function statefulPost<T>(path: string, bodyObj: Record<string, unknown> = {}): Promise<T> {
  return enqueueStateful(() => rawFetchJson<T>(path, { method: "POST", bodyObj, stateful: true }));
}

export const api = {
  getState: async (): Promise<EngineState> => {
    // Send POST /api/state so _stateToken rides cleanly in the JSON body (zero HTTP header bloat!)
    const st = await statefulPost<EngineState>("/api/state", {});
    return {
      ...st,
      queue: st.queue.map((q) => ({
        ...q,
        reason: humanizeCopy(q.reason),
        memo: humanizeCopy(q.memo),
      })),
      auditLog: st.auditLog.map((e) => ({
        ...e,
        title: humanizeCopy(e.title),
        detail: humanizeCopy(e.detail),
        amountDisplay: humanizeCopy(e.amountDisplay),
      })),
    };
  },
  getLiveTelemetry: () => rawFetchJson<LiveChainTelemetry>("/api/chain/live", { method: "GET", stateful: false }),
  getPresets: async (): Promise<DemoPreset[]> => {
    const list = await rawFetchJson<DemoPreset[]>("/api/demo/presets", { method: "GET", stateful: false });
    return list.map((p) => ({
      ...p,
      label: humanizeCopy(p.label),
      description: humanizeCopy(p.description),
    }));
  },
  updatePolicy: (body: {
    perTxLimit: string;
    totalLimit: string;
    expiryHours: number;
    requireVerifiedPayee: boolean;
  }) => statefulPost<{ ok: boolean }>("/api/policy/update", body),
  triggerKillSwitch: () =>
    statefulPost<{ revoked: boolean; txHash: string; isLiveTx: boolean; explorerUrl: string }>(
      "/api/policy/kill-switch"
    ),
  resetSession: () => statefulPost<{ active: boolean }>("/api/policy/reset-session"),
  sendPrivately: async (body: { payeeHandle: string; amountTusd8: string; memo?: string }) => {
    const r = await statefulPost<{
      sent: boolean;
      payeeHandle: string;
      payeeDisplayName: string;
      amountDisplay: string;
      stealthAddress: string;
      feeDisplay: string;
      txHash: string;
      isLiveTx: boolean;
      explorerUrl: string;
    }>("/api/send/private", body);
    return { ...r, amountDisplay: humanizeCopy(r.amountDisplay) };
  },
  processInvoice: async (invoiceText: string): Promise<CopilotResult> => {
    const r = await statefulPost<CopilotResult>("/api/copilot/process", { invoiceText });
    return {
      ...r,
      summary: humanizeCopy(r.summary),
    };
  },
  approveQueued: (id: number) =>
    statefulPost<{ approved: boolean; txHash: string; isLiveTx: boolean; explorerUrl: string }>(
      `/api/queue/${id}/approve`
    ),
  rejectQueued: (id: number) =>
    statefulPost<{ rejected: boolean }>(`/api/queue/${id}/reject`),
  registerPayee: (handle: string, displayName: string) =>
    statefulPost<{ payee: PayeeRecord; stealthKeys?: StealthKeyBundle }>("/api/payees/register", {
      handle,
      displayName,
      autoVerify: true,
    }),
  scanWithViewKey: (viewingPrivKey: string, spendingPubKey: string) =>
    statefulPost<{ count: number; auditorModeReadOnly: boolean; matches: ScannedStealthMatch[] }>(
      "/api/stealth/scan",
      { viewingPrivKey, spendingPubKey }
    ),
  claimStealthPrivately: (body: {
    announcementId: string;
    destinationAddress: string;
    spendingPrivKey?: string;
    viewingPrivKey?: string;
    claimSignature?: string;
  }) =>
    statefulPost<{
      claimed: boolean;
      stealthAddress: string;
      destinationAddress: string;
      amountTusd8: string;
      operatorFeeTusd8: string;
      gasSponsoredByOperator: boolean;
      txHash: string;
      isLiveTx: boolean;
      explorerUrl: string;
    }>("/api/relayer/claim", body),
};
