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

export async function POST(request: NextRequest) {
  const isJsonRequest = request.headers.get("content-type")?.includes("application/json") ?? false;

  function errorResponse(message: string, status: number) {
    if (isJsonRequest) return NextResponse.json({ error: message }, { status });

    const redirectUrl = new URL("/caregiver", request.url);
    redirectUrl.searchParams.set("pilotAccess", "invalid");
    return NextResponse.redirect(redirectUrl, 303);
  }

  try {
    assertSameOrigin(request);
    await requireRateLimit(request, "caregiver_pilot_login", 8, 300);

    if (!pilotAccessEnabled()) {
      return errorResponse("Pilot access is unavailable.", 404);
    }

    const payload = isJsonRequest
      ? await request.json()
      : Object.fromEntries((await request.formData()).entries());
    const parsed = pilotAccessSchema.safeParse(payload);
    const expectedCode = process.env.AYATI_CAREGIVER_PILOT_CODE?.trim();
    const caregiverPassword = process.env.AYATI_DEMO_DEFAULT_PASSWORD;

    if (!parsed.success || !expectedCode || !codesMatch(parsed.data.code, expectedCode)) {
      return errorResponse("The access code was not recognised.", 401);
    }

    if (!caregiverPassword) {
      return errorResponse("Pilot access is unavailable.", 503);
    }

    const supabase = await createSupabaseSessionClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: "caregiver.demo@ayati.invalid",
      password: caregiverPassword
    });

    if (error || !data.user) {
      return errorResponse("Pilot access is unavailable.", 503);
    }

    const principal = await resolvePrincipal(data.user.id);
    if (principal.role !== "caregiver") {
      await supabase.auth.signOut({ scope: "local" });
      return errorResponse("Pilot access is unavailable.", 503);
    }

    return isJsonRequest
      ? NextResponse.json({ redirectTo: "/caregiver" })
      : NextResponse.redirect(new URL("/caregiver", request.url), 303);
  } catch (error) {
    console.error("Unable to open caregiver pilot access", error);
    return safeApiError(error, "Pilot access is unavailable.");
  }
}
