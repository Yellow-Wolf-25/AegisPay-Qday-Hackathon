const CONFIGURED_ENV_URL = process.env.NEXT_PUBLIC_ENGINE_URL || "";

// Ignore dead legacy Render placeholder so Vercel always uses same-origin Next.js /api/* routes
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
    .replace(/SessionRevoked/g, "auto-pay is paused")
    .replace(/ExceedsPerTxLimit/g, "above per-bill limit")
    .replace(/ExceedsTotalSessionBudget/g, "above daily allowance")
    .replace(/non-custodial ERC-5564 stealth meta-address/gi, "private receiving account")
    .replace(/ERC-5564 stealth/gi, "private one-time")
    .replace(/one-time stealth locker/gi, "private one-time account")
    .replace(/1-time stealth locker/gi, "private one-time account")
    .replace(/stealth locker/gi, "private account")
    .replace(/stealth address/gi, "private one-time account")
    .replace(/via x402/gi, "automatically")
    .replace(/x402/gi, "Auto-Pay")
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
const SESSION_SNAPSHOT_KEY = "aegispay-serverless-snapshot-v1";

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

function getSavedSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(SESSION_SNAPSHOT_KEY);
  } catch {
    return null;
  }
}

function storeSnapshot(snap: string | null): void {
  if (!snap || typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_SNAPSHOT_KEY, snap);
  } catch {
    // Ignore storage errors
  }
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const base = resolveEngineBaseUrl();
  const method = (init?.method || "GET").toUpperCase();
  const headers: Record<string, string> = {};
  if (method !== "GET" && method !== "HEAD") {
    headers["Content-Type"] = "application/json";
  }
  const snap = getSavedSnapshot();
  if (snap) {
    headers["x-aegis-snapshot"] = snap;
  }

  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        ...headers,
        ...((init?.headers as Record<string, string>) || {}),
      },
      cache: "no-store",
    });
  } catch {
    // Automatic fallback to same-origin /api/* if an external engine URL was unreachable
    if (base !== "") {
      res = await fetch(path, {
        ...init,
        headers: {
          ...headers,
          ...((init?.headers as Record<string, string>) || {}),
        },
        cache: "no-store",
      });
    } else {
      throw new Error("Network request failed.");
    }
  }

  const nextSnap = res.headers.get("x-aegis-snapshot");
  if (nextSnap) storeSnapshot(nextSnap);

  const data = await res.json();
  if (!res.ok) {
    throw new Error(humanizeCopy(data.error || data.message || `Request failed (${res.status})`));
  }
  return data as T;
}

export const api = {
  getState: async (): Promise<EngineState> => {
    const st = await apiJson<EngineState>("/api/state");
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
  getLiveTelemetry: () => apiJson<LiveChainTelemetry>("/api/chain/live"),
  getPresets: async (): Promise<DemoPreset[]> => {
    const list = await apiJson<DemoPreset[]>("/api/demo/presets");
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
  }) => apiJson<{ ok: boolean }>("/api/policy/update", { method: "POST", body: JSON.stringify(body) }),
  triggerKillSwitch: () =>
    apiJson<{ revoked: boolean; txHash: string; isLiveTx: boolean; explorerUrl: string }>(
      "/api/policy/kill-switch",
      { method: "POST" }
    ),
  resetSession: () =>
    apiJson<{ active: boolean }>("/api/policy/reset-session", { method: "POST" }),
  sendPrivately: async (body: { payeeHandle: string; amountTusd8: string; memo?: string }) => {
    const r = await apiJson<{
      sent: boolean;
      payeeHandle: string;
      payeeDisplayName: string;
      amountDisplay: string;
      stealthAddress: string;
      feeDisplay: string;
      txHash: string;
      isLiveTx: boolean;
      explorerUrl: string;
    }>("/api/send/private", { method: "POST", body: JSON.stringify(body) });
    return { ...r, amountDisplay: humanizeCopy(r.amountDisplay) };
  },
  processInvoice: async (invoiceText: string): Promise<CopilotResult> => {
    const r = await apiJson<CopilotResult>("/api/copilot/process", {
      method: "POST",
      body: JSON.stringify({ invoiceText }),
    });
    return {
      ...r,
      summary: humanizeCopy(r.summary),
    };
  },
  approveQueued: (id: number) =>
    apiJson<{ approved: boolean; txHash: string; isLiveTx: boolean; explorerUrl: string }>(
      `/api/queue/${id}/approve`,
      { method: "POST" }
    ),
  rejectQueued: (id: number) =>
    apiJson<{ rejected: boolean }>(`/api/queue/${id}/reject`, { method: "POST" }),
  registerPayee: (handle: string, displayName: string) =>
    apiJson<{ payee: PayeeRecord; stealthKeys?: StealthKeyBundle }>("/api/payees/register", {
      method: "POST",
      body: JSON.stringify({ handle, displayName, autoVerify: true }),
    }),
  scanWithViewKey: (viewingPrivKey: string, spendingPubKey: string) =>
    apiJson<{ count: number; auditorModeReadOnly: boolean; matches: ScannedStealthMatch[] }>(
      "/api/stealth/scan",
      {
        method: "POST",
        body: JSON.stringify({ viewingPrivKey, spendingPubKey }),
      }
    ),
  claimStealthPrivately: (body: {
    announcementId: string;
    destinationAddress: string;
    spendingPrivKey?: string;
    viewingPrivKey?: string;
    claimSignature?: string;
  }) =>
    apiJson<{
      claimed: boolean;
      stealthAddress: string;
      destinationAddress: string;
      amountTusd8: string;
      operatorFeeTusd8: string;
      gasSponsoredByOperator: boolean;
      txHash: string;
      isLiveTx: boolean;
      explorerUrl: string;
    }>("/api/relayer/claim", { method: "POST", body: JSON.stringify(body) }),
};
