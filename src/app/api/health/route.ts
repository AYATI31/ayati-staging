import { getSupabaseConnectionStatus } from "@/lib/supabase/server-config";

export const dynamic = "force-dynamic";

export async function GET() {
  const database = await getSupabaseConnectionStatus().catch(() => ({ connected: false }));
  const ready = database.connected === true;

  return Response.json(
    {
      checks: {
        app: "ok",
        database: ready ? "ok" : "unavailable"
      },
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 8) ?? "local",
      status: ready ? "ready" : "degraded"
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0"
      },
      status: ready ? 200 : 503
    }
  );
}
