export const ENGINE_URL =
  process.env.NEXT_PUBLIC_ENGINE_URL || "http://127.0.0.1:8402";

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

export interface PayeeRecord {
  handle: string;
  handleHash: string;
  displayName: string;
  payoutAddress: string;
  spendingPubKey: string;
  viewingPubKey: string;
  verified: boolean;
  active: boolean;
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
  explorerUrl?: string;
}

export interface EngineState {
  chainId: number;
  tusd8Address: string;
  policyVaultAddress: string;
  aiMode?: string;
  vaultBalanceUnits: string;
  vaultBalanceDisplay: string;
  session: SessionState;
  payees: PayeeRecord[];
  announcements: StealthAnnouncement[];
  queue: QueuedItem[];
  auditLog: AuditEntry[];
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

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${ENGINE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getState: () => apiJson<EngineState>("/api/state"),
  getPresets: () => apiJson<DemoPreset[]>("/api/demo/presets"),
  updatePolicy: (body: {
    perTxLimit: string;
    totalLimit: string;
    expiryHours: number;
    requireVerifiedPayee: boolean;
  }) => apiJson<{ ok: boolean }>("/api/policy/update", { method: "POST", body: JSON.stringify(body) }),
  triggerKillSwitch: () =>
    apiJson<{ revoked: boolean; txHash: string }>("/api/policy/kill-switch", { method: "POST" }),
  resetSession: () =>
    apiJson<{ active: boolean }>("/api/policy/reset-session", { method: "POST" }),
  sendPrivately: (body: { payeeHandle: string; amountTusd8: string; memo?: string }) =>
    apiJson<{
      sent: boolean;
      payeeHandle: string;
      payeeDisplayName: string;
      amountDisplay: string;
      stealthAddress: string;
      feeDisplay: string;
      txHash: string;
      explorerUrl: string;
    }>("/api/send/private", { method: "POST", body: JSON.stringify(body) }),
  processInvoice: (invoiceText: string) =>
    apiJson<CopilotResult>("/api/copilot/process", {
      method: "POST",
      body: JSON.stringify({ invoiceText }),
    }),
  approveQueued: (id: number) =>
    apiJson<{ approved: boolean; txHash: string }>(`/api/queue/${id}/approve`, { method: "POST" }),
  rejectQueued: (id: number) =>
    apiJson<{ rejected: boolean }>(`/api/queue/${id}/reject`, { method: "POST" }),
  registerPayee: (handle: string, displayName: string) =>
    apiJson<{ payee: PayeeRecord }>("/api/payees/register", {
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
    spendingPrivKey: string;
    viewingPrivKey: string;
  }) =>
    apiJson<{
      claimed: boolean;
      stealthAddress: string;
      destinationAddress: string;
      amountTusd8: string;
      operatorFeeTusd8: string;
      gasSponsoredByOperator: boolean;
      txHash: string;
      explorerUrl: string;
    }>("/api/relayer/claim", { method: "POST", body: JSON.stringify(body) }),
};
