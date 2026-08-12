import type { Metadata } from "next";
import { CaregiverAccessPanel } from "@/components/CaregiverAccessPanel";
import { CaregiverExperience } from "@/components/CaregiverExperience";
import { getPrincipal } from "@/lib/auth/principal";
import { getCaregiverDependents } from "@/lib/supabase/caregiver";

export const metadata: Metadata = {
  title: "Caregiver App",
  description: "AYATI caregiver app for managing dependents, booking on behalf of patients, shared timelines, and care coordination."
};

export default async function CaregiverPage({
  searchParams
}: {
  searchParams: Promise<{ pilotAccess?: string }>;
}) {
  const principal = await getPrincipal();
  const { pilotAccess } = await searchParams;

  if (principal?.role !== "caregiver") {
    return (
      <CaregiverAccessPanel
        accessError={pilotAccess === "invalid" ? "The access code was not recognised." : undefined}
        signedInAsDifferentRole={Boolean(principal)}
      />
    );
  }

  const dependents = await getCaregiverDependents();
  const snapshotKey = dependents
    .map((dependent) => `${dependent.id}:${dependent.journey?.updatedAt ?? dependent.consentStatus}`)
    .join("|");

  return (
    <div className="bg-ayati-warm">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <CaregiverExperience initialDependents={dependents} key={snapshotKey} />
      </div>
    </div>
  );
}
