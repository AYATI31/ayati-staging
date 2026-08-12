import { AppFooter } from "@/components/AppFooter";
import { AppHeader } from "@/components/AppHeader";
import { SupabaseEnvironmentBanner } from "@/components/SupabaseEnvironmentBanner";
import { requirePageRole } from "@/lib/auth/page-access";

export const dynamic = "force-dynamic";

export default async function ClinicAdminSurfaceLayout({ children }: { children: React.ReactNode }) {
  await requirePageRole(["clinic_staff", "ayati_admin"], "/clinic-admin");

  return (
    <>
      <AppHeader surface="clinic-admin" />
      <SupabaseEnvironmentBanner />
      <main>{children}</main>
      <AppFooter surface="clinic-admin" />
    </>
  );
}
