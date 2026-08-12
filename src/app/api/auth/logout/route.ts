import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin, safeApiError } from "@/lib/api-security";
import { createSupabaseSessionClient } from "@/lib/supabase/session";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const supabase = await createSupabaseSessionClient();
    await supabase.auth.signOut({ scope: "local" });
    return NextResponse.json({ signedOut: true });
  } catch (error) {
    console.error("Unable to sign out", error);
    return safeApiError(error);
  }
}
