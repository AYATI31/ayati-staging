import { AppFooter } from "@/components/AppFooter";
import { AppHeader } from "@/components/AppHeader";

export default function PatientSurfaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppHeader surface="patient" />
      <main>{children}</main>
      <AppFooter surface="patient" />
    </>
  );
}
