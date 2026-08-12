import { LockKeyhole, UsersRound } from "lucide-react";
import { CaregiverPilotAccessForm } from "@/components/CaregiverPilotAccessForm";

export function CaregiverAccessPanel({
  accessError,
  signedInAsDifferentRole
}: {
  accessError?: string;
  signedInAsDifferentRole: boolean;
}) {
  return (
    <div className="safe-page mx-auto grid min-h-[calc(100dvh-154px)] max-w-lg content-center px-4 py-8 sm:px-6">
      <section className="rounded-md bg-white p-5 shadow-sm ring-1 ring-ayati-line sm:p-6" aria-labelledby="caregiver-access-heading">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ayati-mint text-ayati-teal">
          <UsersRound className="h-5 w-5" aria-hidden="true" />
        </span>
        <p className="mt-5 text-sm font-medium text-ayati-teal">Family care</p>
        <h1 id="caregiver-access-heading" className="mt-1 text-3xl font-medium text-ayati-ink">Caregiver access</h1>
        <p className="mt-2 text-sm leading-6 text-ayati-muted">Enter the AYATI pilot code to open the fictional family journeys.</p>

        {signedInAsDifferentRole ? (
          <p className="mt-4 flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800" role="status">
            <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            Enter the caregiver pilot code to switch into family care.
          </p>
        ) : null}

        <div className="mt-5">
          <CaregiverPilotAccessForm initialError={accessError} />
        </div>
      </section>
    </div>
  );
}
