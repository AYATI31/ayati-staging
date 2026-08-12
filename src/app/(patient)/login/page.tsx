import type { Metadata } from "next";
import { LockKeyhole } from "lucide-react";
import { AccessForm } from "@/components/AccessForm";

export const metadata: Metadata = {
  title: "Staff Access",
  description: "Staff access page for clinic admins and AYATI super admins."
};

export default async function LoginPage({ searchParams }: { searchParams?: Promise<{ next?: string; reason?: string }> }) {
  const query = await searchParams;
  const caregiverAccess = query?.next === "/caregiver";

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6 lg:px-8">
      <section className="rounded-md border border-ayati-line bg-white p-6">
        <div className="flex h-12 w-12 items-center justify-center rounded-md bg-ayati-mint text-ayati-teal">
          <LockKeyhole className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-3xl font-semibold text-ayati-ink">{caregiverAccess ? "Caregiver access" : "Staff access"}</h1>
        <p className="mt-3 text-base leading-7 text-ayati-muted">
          {caregiverAccess ? "Sign in to coordinate care for your linked family members." : "Secure access for authorised operating teams."}
        </p>
        {query?.reason === "role" ? (
          <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800" role="status">
            This area needs a different authorised account.
          </p>
        ) : null}
        <div className="mt-6">
          <AccessForm buttonLabel={caregiverAccess ? "Open caregiver mode" : "Continue"} nextPath={query?.next} />
        </div>
      </section>
    </div>
  );
}
