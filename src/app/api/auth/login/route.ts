import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, requireRateLimit, safeApiError } from "@/lib/api-security";
import { resolvePrincipal } from "@/lib/auth/principal";
import { createSupabaseSessionClient } from "@/lib/supabase/session";

const loginSchema = z.object({
  email: z.string().email().max(254),
  nextPath: z.string().max(200).optional(),
  password: z.string().min(8).max(200)
});

function safeNextPath(value: string | undefined, role: Awaited<ReturnType<typeof resolvePrincipal>>["role"]) {
  const fallback = role === "ayati_admin" ? "/ayati-admin" : role === "clinic_staff" ? "/clinic-admin" : role === "caregiver" ? "/caregiver" : "/";
  if (!value?.startsWith("/") || value.startsWith("//")) return fallback;

  const allowedPrefix = role === "ayati_admin"
    ? "/ayati-admin"
    : role === "clinic_staff"
      ? "/clinic-admin"
      : role === "caregiver"
        ? "/caregiver"
        : "/";

  return value === allowedPrefix || value.startsWith(`${allowedPrefix}/`) ? value : fallback;
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireRateLimit(request, "staff_login", 8, 300);
    const parsed = loginSchema.safeParse(await request.json());

    if (!parsed.success) {
      return NextResponse.json({ error: "Check your email and password." }, { status: 400 });
    }

    const supabase = await createSupabaseSessionClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password
    });

    if (error || !data.user) {
      return NextResponse.json({ error: "Email or password was not recognised." }, { status: 401 });
    }

    const principal = await resolvePrincipal(data.user.id);
    return NextResponse.json({ redirectTo: safeNextPath(parsed.data.nextPath, principal.role) });
  } catch (error) {
    console.error("Unable to sign in", error);
    return safeApiError(error);
  }
}
