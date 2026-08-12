import { TriangleAlert } from "lucide-react";
import { getSupabaseConnectionStatus } from "@/lib/supabase/server-config";
import { isDebugMode } from "@/lib/ui-mode";

export async function SupabaseEnvironmentBanner() {
  if (!isDebugMode) {
    return null;
  }

  const status = await getSupabaseConnectionStatus();

  if (status.connected) {
    return null;
  }

  return (
    <section className="border-b border-ayati-line bg-ayati-paper">
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2 rounded-md border border-ayati-line bg-white px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2">
            <TriangleAlert className="mt-0.5 h-4 w-4 text-ayati-coral" aria-hidden="true" />
            <div>
              <p className="font-semibold text-ayati-ink">
                {status.environment.isConfigured ? "Supabase connection failed" : "Supabase not fully configured"}
              </p>
              <p className="mt-1 text-ayati-muted">
                {status.reason}
              </p>
            </div>
          </div>
          {status.environment.warnings.length > 0 ? (
            <p className="text-xs leading-5 text-ayati-muted">{status.environment.warnings.join(" ")}</p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
