import type { Metadata } from "next";
import { ClinicAdminDashboard } from "@/components/ClinicAdminDashboard";
import { getClinicWorkspaceIdentity } from "@/lib/supabase/clinic-workspace";

export const metadata: Metadata = {
  title: "Clinic Workspace",
  description: "Clinic workspace for AYATI inquiry continuity, priority, operational recommendations, and coordinator notes."
};

export default async function ClinicAdminPage() {
  const clinic = await getClinicWorkspaceIdentity();

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <ClinicAdminDashboard clinic={clinic} />
    </div>
  );
}
