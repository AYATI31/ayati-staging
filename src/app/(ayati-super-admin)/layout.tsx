import { AppFooter } from "@/components/AppFooter";
import { AppHeader } from "@/components/AppHeader";
import { SupabaseEnvironmentBanner } from "@/components/SupabaseEnvironmentBanner";
import { requirePageRole } from "@/lib/auth/page-access";

export const dynamic = "force-dynamic";

export default async function AyatiSuperAdminSurfaceLayout({ children }: { children: React.ReactNode }) {
  await requirePageRole(["ayati_admin"], "/ayati-admin");

  return (
    <>
      <AppHeader surface="ayati-super-admin" />
      <SupabaseEnvironmentBanner />
      <main>{children}</main>
      <AppFooter surface="ayati-super-admin" />
    </>
  );
}
