import "server-only";

import { createHmac } from "node:crypto";
import type { NextRequest } from "next/server";
import { AccessDeniedError, assertStaffCanAccessInquiry } from "@/lib/auth/principal";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

function getSecuritySecret() {
  return process.env.PATIENT_ACCESS_SIGNING_SECRET || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
}

export function assertSameOrigin(request: Request | NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return;

  const requestUrl = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host")?.trim();
  const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const requestOrigin = host ? `${forwardedProtocol || requestUrl.protocol.replace(":", "")}://${host}` : requestUrl.origin;
  const allowedOrigins = new Set([
    requestOrigin,
    process.env.NEXT_PUBLIC_APP_ORIGIN?.trim()
  ].filter((value): value is string => Boolean(value)));

  if (!allowedOrigins.has(origin)) {
    throw new ApiSecurityError("Request origin is not allowed.", 403);
  }
}

function requestIdentityHash(request: NextRequest, scope: string) {
  const secret = getSecuritySecret();
  if (!secret) throw new ApiSecurityError("Security configuration is incomplete.", 503);

  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const userAgent = request.headers.get("user-agent")?.slice(0, 160) || "unknown";
  return createHmac("sha256", secret).update(`${scope}:${forwardedFor}:${userAgent}`).digest("hex");
}

export async function requireRateLimit(request: NextRequest, scope: string, limit: number, windowSeconds: number) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.rpc("consume_api_rate_limit", {
    p_identifier_hash: requestIdentityHash(request, scope),
    p_limit: limit,
    p_scope: scope,
    p_window_seconds: windowSeconds
  });

  if (error) throw error;
  if (!data) throw new ApiSecurityError("Too many attempts. Try again later.", 429);
}

export class ApiSecurityError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiSecurityError";
    this.status = status;
  }
}

export function safeApiError(error: unknown, fallback = "Something did not update. Try again.") {
  if (error instanceof AccessDeniedError) {
    return Response.json({ error: error.message }, { status: error.status });
  }

  if (error instanceof ApiSecurityError) {
    return Response.json({ error: error.message }, { status: error.status });
  }

  return Response.json({ error: fallback }, { status: 500 });
}

export async function requireStaffInquiryReference(params: Promise<{ reference: string }>) {
  const { reference } = await params;
  if (!reference) throw new ApiSecurityError("Missing inquiry reference.", 400);
  await assertStaffCanAccessInquiry(reference);
  return reference;
}
