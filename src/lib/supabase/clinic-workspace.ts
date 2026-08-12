import "server-only";

import { requireStaffPrincipal } from "@/lib/auth/principal";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export type ClinicWorkspaceIdentity = {
  id: string;
  name: string;
  slug: string;
};

export async function getClinicWorkspaceIdentity(): Promise<ClinicWorkspaceIdentity | null> {
  const principal = await requireStaffPrincipal();
  const supabase = createSupabaseAdminClient();
  let query = supabase.from("clinics").select("id, name, slug").neq("status", "archived").order("name").limit(1);

  if (principal.role === "clinic_staff") {
    if (!principal.clinicIds.length) return null;
    query = query.in("id", principal.clinicIds);
  }

  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data;
}
