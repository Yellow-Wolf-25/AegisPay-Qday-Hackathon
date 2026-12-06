import { NextRequest, NextResponse } from "next/server";
import {
  buildClientStateResponse,
  fetchLiveTelemetry,
  getDemoPresets,
  handleApproveQueued,
  handleDirectSend,
  handleKillSwitch,
  handleProcessInvoice,
  handleRegisterPayee,
  handleRejectQueued,
  handleRelayerClaim,
  handleResetSession,
  handleScanStealth,
  handleUpdatePolicy,
  loadOrHydrateState,
  serializeStateSnapshot,
} from "@/lib/serverEngine";
import {
  deriveStealthAddress as cryptoDeriveStealth,
  generateStealthBundle as cryptoKeygen,
  keccak256Hex as cryptoKeccak,
} from "@/lib/crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonWithSnapshot(data: unknown, snapshotB64?: string, status = 200) {
  const headers: Record<string, string> = {
    "Cache-Control": "no-store, max-age=0",
  };
  if (snapshotB64) {
    headers["x-aegis-snapshot"] = snapshotB64;
  }
  return NextResponse.json(data, { status, headers });
}

async function tryProxyLocalRust(
  req: NextRequest,
  subpath: string,
  rawBody?: string
): Promise<NextResponse | null> {
  // Only proxy to local rust-engine when explicitly configured or running locally (never on Vercel)
  if (process.env.VERCEL) return null;
  const rustBase = process.env.ENGINE_INTERNAL_URL || "http://127.0.0.1:8402";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 220);
  try {
    const upstream = await fetch(`${rustBase}/api/${subpath}`, {
      method: req.method,
      headers: { "Content-Type": "application/json" },
      body: req.method !== "GET" && req.method !== "HEAD" ? rawBody : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    const bodyText = await upstream.text();
    return new NextResponse(bodyText, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    clearTimeout(timer);
    return null;
  }
}

async function dispatch(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const { path } = await context.params;
  const subpath = (path || []).join("/");
  const rawBody = req.method !== "GET" && req.method !== "HEAD" ? await req.text() : "";

  const proxied = await tryProxyLocalRust(req, subpath, rawBody);
  if (proxied) return proxied;

  const snapshotIn = req.headers.get("x-aegis-snapshot");
  const st = loadOrHydrateState(snapshotIn);

  try {
    if (req.method === "GET") {
      if (subpath === "health") {
        return jsonWithSnapshot({ status: "ok", service: "aegispay-serverless-engine", chainId: 44005 });
      }
      if (subpath === "state") {
        return jsonWithSnapshot(buildClientStateResponse(st), serializeStateSnapshot(st));
      }
      if (subpath === "chain/live") {
        const telemetry = await fetchLiveTelemetry();
        return jsonWithSnapshot(telemetry);
      }
      if (subpath === "demo/presets") {
        return jsonWithSnapshot(getDemoPresets());
      }
    }

    if (req.method === "POST") {
      const body = rawBody ? JSON.parse(rawBody) : {};

      if (subpath === "copilot/process") {
        const res = handleProcessInvoice(st, String(body.invoiceText || ""));
        return jsonWithSnapshot(res, serializeStateSnapshot(st));
      }
      if (subpath === "send/private") {
        const res = handleDirectSend(st, body);
        return jsonWithSnapshot(res, serializeStateSnapshot(st));
      }
      if (subpath === "policy/update") {
        const res = handleUpdatePolicy(st, body);
        return jsonWithSnapshot(res, serializeStateSnapshot(st));
      }
      if (subpath === "policy/kill-switch") {
        const res = handleKillSwitch(st);
        return jsonWithSnapshot(res, serializeStateSnapshot(st));
      }
      if (subpath === "policy/reset-session") {
        const res = handleResetSession(st);
        return jsonWithSnapshot(res, serializeStateSnapshot(st));
      }
      if (subpath === "payees/register") {
        const res = handleRegisterPayee(st, body);
        return jsonWithSnapshot(res, serializeStateSnapshot(st));
      }
      if (subpath === "stealth/keygen") {
        return jsonWithSnapshot(cryptoKeygen());
      }
      if (subpath === "stealth/derive") {
        const inv = body.invoiceRef || cryptoKeccak("direct-pay");
        return jsonWithSnapshot(
          cryptoDeriveStealth(body.spendingPubKey, body.viewingPubKey, inv)
        );
      }
      if (subpath === "stealth/scan") {
        const res = handleScanStealth(st, body);
        return jsonWithSnapshot(res, serializeStateSnapshot(st));
      }
      if (subpath === "relayer/claim") {
        const res = handleRelayerClaim(st, body);
        return jsonWithSnapshot(res, serializeStateSnapshot(st));
      }

      const approveMatch = subpath.match(/^queue\/(\d+)\/approve$/);
      if (approveMatch) {
        const res = handleApproveQueued(st, Number(approveMatch[1]));
        return jsonWithSnapshot(res, serializeStateSnapshot(st));
      }

      const rejectMatch = subpath.match(/^queue\/(\d+)\/reject$/);
      if (rejectMatch) {
        const res = handleRejectQueued(st, Number(rejectMatch[1]));
        return jsonWithSnapshot(res, serializeStateSnapshot(st));
      }
    }

    return jsonWithSnapshot({ error: `Unknown endpoint /api/${subpath}` }, undefined, 404);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Request failed";
    return jsonWithSnapshot({ error: msg }, serializeStateSnapshot(st), 400);
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return dispatch(req, context);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return dispatch(req, context);
}
