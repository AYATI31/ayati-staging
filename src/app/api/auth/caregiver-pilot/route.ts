import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, requireRateLimit, safeApiError } from "@/lib/api-security";
import { resolvePrincipal } from "@/lib/auth/principal";
import { createSupabaseSessionClient } from "@/lib/supabase/session";

const pilotAccessSchema = z.object({
  code: z.string().regex(/^\d{4}$/)
});

function pilotAccessEnabled() {
  return process.env.NEXT_PUBLIC_AYATI_MODE === "pilot" || process.env.NEXT_PUBLIC_AYATI_MODE === "demo";
}

function codesMatch(actual: string, expected: string) {
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
}

function valueProfile(value: string | undefined) {
  if (value === undefined) return { present: false };

  const nonByteCharacters = Array.from(value)
    .map((character, index) => ({ codePoint: character.codePointAt(0) ?? 0, index }))
    .filter(({ codePoint }) => codePoint > 255)
    .slice(0, 5);

  return {
    present: true,
    length: value.length,
    byteStringSafe: nonByteCharacters.length === 0,
    nonByteCharacters
  };
}

function diagnosticConfig() {
  return {
    ayatiMode: valueProfile(process.env.NEXT_PUBLIC_AYATI_MODE),
    caregiverCode: valueProfile(process.env.AYATI_CAREGIVER_PILOT_CODE),
    caregiverPassword: valueProfile(process.env.AYATI_DEMO_DEFAULT_PASSWORD),
    publicSupabaseKey: valueProfile(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
    publicSupabaseUrl: valueProfile(process.env.NEXT_PUBLIC_SUPABASE_URL),
    signingSecret: valueProfile(process.env.PATIENT_ACCESS_SIGNING_SECRET),
    supabaseSecret: valueProfile(process.env.SUPABASE_SECRET_KEY),
    supabaseServiceRole: valueProfile(process.env.SUPABASE_SERVICE_ROLE_KEY)
  };
}

export async function POST(request: NextRequest) {
  const isJsonRequest = request.headers.get("content-type")?.includes("application/json") ?? false;
  let stage = "request_received";

  function errorResponse(message: string, status: number) {
    if (isJsonRequest) return NextResponse.json({ error: message }, { status });

    const redirectUrl = new URL("/caregiver", request.url);
    redirectUrl.searchParams.set("pilotAccess", "invalid");
    return NextResponse.redirect(redirectUrl, 303);
  }

  try {
    stage = "same_origin";
    assertSameOrigin(request);

    stage = "rate_limit";
    await requireRateLimit(request, "caregiver_pilot_login", 8, 300);

    stage = "pilot_mode";
    if (!pilotAccessEnabled()) {
      return errorResponse("Pilot access is unavailable.", 404);
    }

    stage = "parse_payload";
    const payload = isJsonRequest
      ? await request.json()
      : Object.fromEntries((await request.formData()).entries());
    const parsed = pilotAccessSchema.safeParse(payload);
    const expectedCode = process.env.AYATI_CAREGIVER_PILOT_CODE?.trim();
    const caregiverPassword = process.env.AYATI_DEMO_DEFAULT_PASSWORD;

    stage = "validate_code";
    if (!parsed.success || !expectedCode || !codesMatch(parsed.data.code, expectedCode)) {
      return errorResponse("The access code was not recognised.", 401);
    }

    stage = "validate_demo_password";
    if (!caregiverPassword) {
      return errorResponse("Pilot access is unavailable.", 503);
    }

    stage = "create_session_client";
    const supabase = await createSupabaseSessionClient();

    stage = "sign_in_with_password";
    const { data, error } = await supabase.auth.signInWithPassword({
      email: "caregiver.demo@ayati.invalid",
      password: caregiverPassword
    });

    if (error || !data.user) {
      console.error("Caregiver pilot sign-in rejected", {
        stage,
        authErrorCode: error?.code ?? null,
        authStatus: error?.status ?? null
      });
      return errorResponse("Pilot access is unavailable.", 503);
    }

    stage = "resolve_principal";
    const principal = await resolvePrincipal(data.user.id);
    if (principal.role !== "caregiver") {
      stage = "sign_out_wrong_role";
      await supabase.auth.signOut({ scope: "local" });
      return errorResponse("Pilot access is unavailable.", 503);
    }

    stage = "success_response";
    return isJsonRequest
      ? NextResponse.json({ redirectTo: "/caregiver" })
      : NextResponse.redirect(new URL("/caregiver", request.url), 303);
  } catch (error) {
    const errorObject = error instanceof Error
      ? { message: error.message, name: error.name, stack: error.stack }
      : { message: String(error), name: "UnknownError", stack: undefined };

    console.error("Unable to open caregiver pilot access", {
      stage,
      error: errorObject,
      config: diagnosticConfig()
    });
    return safeApiError(error, "Pilot access is unavailable.");
  }
}
