import type { Metadata } from "next";
import { CareActionPilotAnalytics } from "@/components/care-actions/CareActionPilotAnalytics";
import { getCareActionQueue } from "@/lib/supabase/care-actions";

export const metadata: Metadata = {
  title: "Care Action Pilot Metrics",
  description: "AYATI Care Action pilot execution metrics."
};

export default async function CareActionPilotMetricsPage() {
  const snapshot = await getCareActionQueue({ clinicSlug: "bayt-dental-care" });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <CareActionPilotAnalytics snapshot={snapshot} />
    </div>
  );
}
