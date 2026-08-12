import type { ReactNode } from "react";
import { OwnershipChip } from "@/components/journey/OwnershipChip";
import { TimelineDots, type LockedJourneyStage } from "@/components/TimelineDots";
import type { PatientJourneyOwnership } from "@/types";

export type { LockedJourneyStage } from "@/components/TimelineDots";

export type PatientJourneyRailProps = {
  action?: ReactNode;
  actionHref?: string;
  actionLabel?: string;
  currentStage: LockedJourneyStage;
  direction?: "ltr" | "rtl";
  ownership: PatientJourneyOwnership;
  statusText: string;
};

export function PatientJourneyRail({
  action,
  actionHref = "#support",
  actionLabel,
  currentStage,
  direction = "ltr",
  ownership,
  statusText
}: PatientJourneyRailProps) {
  const shouldShowAction = Boolean((action || actionLabel) && ownership === "patient");

  return (
    <section aria-label="Journey progress" className="rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line" dir={direction}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <OwnershipChip ownership={ownership} />
        <p className="text-sm font-medium text-ayati-muted">{statusText}</p>
      </div>

      <div className="mt-5">
        <TimelineDots currentStage={currentStage} direction={direction} />
      </div>

      {shouldShowAction ? (
        action ?? (
          <a
            href={actionHref}
            className="focus-ring mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-ayati-teal px-5 py-3 text-sm font-medium text-white hover:bg-[#0B5552]"
          >
            {actionLabel}
          </a>
        )
      ) : (
        <p className="mt-4 text-sm font-medium text-ayati-muted">Nothing needed right now</p>
      )}
    </section>
  );
}
