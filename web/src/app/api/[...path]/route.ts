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
  loadIsolatedTenantState,
  serializeSignedStateToken,
} from "@/lib/serverEngine";
import {
  deriveStealthAddress as cryptoDeriveStealth,
  generateStealthBundle as cryptoKeygen,
  keccak256Hex as cryptoKeccak,
} from "@/lib/crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonResp(data: Record<string, unknown> | unknown[], stateToken?: string, status = 200) {
  const headers: Record<string, string> = {
    "Cache-Control": "no-store, max-age=0",
  };
  if (stateToken && !Array.isArray(data)) {
    return NextResponse.json({ ...data, _stateToken: stateToken }, { status, headers });
  }
  return NextResponse.json(data, { status, headers });
}

async function tryProxyLocalRust(
  req: NextRequest,
  subpath: string,
  rawBody?: string
): Promise<NextResponse | null> {
  // Only proxy when ENGINE_INTERNAL_URL is explicitly configured (never on Vercel)
  if (process.env.VERCEL || !process.env.ENGINE_INTERNAL_URL) return null;
  const rustBase = process.env.ENGINE_INTERNAL_URL;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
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

  try {
    if (req.method === "GET") {
      if (subpath === "health") {
        return jsonResp({ status: "ok", service: "aegispay-serverless-engine", chainId: 44005 });
      }
      if (subpath === "state") {
        // Fresh isolated state for stateless GET callers (never touches shared global memory!)
        const fresh = loadIsolatedTenantState(null);
        return jsonResp(buildClientStateResponse(fresh), serializeSignedStateToken(fresh));
      }
      if (subpath === "chain/live") {
        const telemetry = await fetchLiveTelemetry();
        return jsonResp(telemetry as unknown as Record<string, unknown>);
      }
      if (subpath === "demo/presets") {
        return jsonResp(getDemoPresets());
      }
    }

    if (req.method === "POST") {
      const body = rawBody ? JSON.parse(rawBody) : {};
      const incomingToken = typeof body._stateToken === "string" ? body._stateToken : null;
      const st = loadIsolatedTenantState(incomingToken);

      if (subpath === "state") {
        return jsonResp(buildClientStateResponse(st), serializeSignedStateToken(st));
      }
      if (subpath === "copilot/process") {
        const res = handleProcessInvoice(st, String(body.invoiceText || ""));
        return jsonResp(res as unknown as Record<string, unknown>, serializeSignedStateToken(st));
      }
      if (subpath === "send/private") {
        const res = handleDirectSend(st, body);
        return jsonResp(res, serializeSignedStateToken(st));
      }
      if (subpath === "policy/update") {
        const res = handleUpdatePolicy(st, body);
        return jsonResp(res, serializeSignedStateToken(st));
      }
      if (subpath === "policy/kill-switch") {
        const res = handleKillSwitch(st);
        return jsonResp(res, serializeSignedStateToken(st));
      }
      if (subpath === "policy/reset-session") {
        const res = handleResetSession(st);
        return jsonResp(res, serializeSignedStateToken(st));
      }
      if (subpath === "payees/register") {
        const res = handleRegisterPayee(st, body);
        return jsonResp(res as unknown as Record<string, unknown>, serializeSignedStateToken(st));
      }
      if (subpath === "stealth/keygen") {
        return jsonResp(cryptoKeygen() as unknown as Record<string, unknown>);
      }
      if (subpath === "stealth/derive") {
        const inv = body.invoiceRef || cryptoKeccak("direct-pay");
        return jsonResp(
          cryptoDeriveStealth(body.spendingPubKey, body.viewingPubKey, inv) as unknown as Record<string, unknown>
        );
      }
      if (subpath === "stealth/scan") {
        const res = handleScanStealth(st, body);
        return jsonResp(res as unknown as Record<string, unknown>, serializeSignedStateToken(st));
      }
      if (subpath === "relayer/claim") {
        const res = handleRelayerClaim(st, body);
        return jsonResp(res, serializeSignedStateToken(st));
      }

      const approveMatch = subpath.match(/^queue\/(\d+)\/approve$/);
      if (approveMatch) {
        const res = handleApproveQueued(st, Number(approveMatch[1]));
        return jsonResp(res, serializeSignedStateToken(st));
      }

      const rejectMatch = subpath.match(/^queue\/(\d+)\/reject$/);
      if (rejectMatch) {
        const res = handleRejectQueued(st, Number(rejectMatch[1]));
        return jsonResp(res, serializeSignedStateToken(st));
      }
    }

    return jsonResp({ error: `Unknown endpoint /api/${subpath}` }, undefined, 404);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Request failed";
    return jsonResp({ error: msg }, undefined, 400);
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
