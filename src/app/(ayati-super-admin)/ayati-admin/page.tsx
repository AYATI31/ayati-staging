import type { Metadata } from "next";
import { AyatiAdminDashboard } from "@/components/AyatiAdminDashboard";
import { getAdminPilotSnapshot } from "@/lib/supabase/admin-pilot";

export const metadata: Metadata = {
  title: "AYATI Super Admin",
  description: "AYATI super admin control surface for clinic quality, approvals, search insights, and inquiry exports."
};

export default async function AyatiAdminPage() {
  const snapshot = await getAdminPilotSnapshot();

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <AyatiAdminDashboard snapshot={snapshot} />
    </div>
  );
}
