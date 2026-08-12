import { Check, Circle, MapPin } from "lucide-react";
import { clsx } from "clsx";
import { forwardRef } from "react";
import { journeyCopy } from "@/lib/i18n/journey";
import type { PatientConfidenceRailStage, PatientJourneyLocale } from "@/types";

type MilestoneProps = {
  locale: PatientJourneyLocale;
  stage: PatientConfidenceRailStage;
};

function markerClasses(state: PatientConfidenceRailStage["state"]) {
  if (state === "complete") return "border-ayati-teal bg-ayati-teal text-white";
  if (state === "current") {
    return "border-ayati-coral bg-white text-ayati-coral ring-4 ring-[#FFF0E8] motion-safe:animate-pulse motion-reduce:animate-none";
  }

  return "border-ayati-line bg-white text-ayati-muted";
}

function MilestoneMarker({ state }: { state: PatientConfidenceRailStage["state"] }) {
  if (state === "complete") return <Check className="h-4 w-4" aria-hidden="true" />;
  if (state === "current") return <MapPin className="h-4 w-4" aria-hidden="true" />;
  return <Circle className="h-3 w-3" aria-hidden="true" />;
}

export const Milestone = forwardRef<HTMLLIElement, MilestoneProps>(function Milestone({ locale, stage }, ref) {
  return (
    <li
      ref={ref}
      aria-current={stage.state === "current" ? "step" : undefined}
      aria-label={stage.assistiveText}
      className="relative z-10 flex min-w-[8.5rem] flex-1 snap-center flex-col items-center px-2 text-center"
      data-current={stage.state === "current" ? "true" : "false"}
    >
      <span
        className={clsx(
          "flex h-12 w-12 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors",
          markerClasses(stage.state)
        )}
      >
        <MilestoneMarker state={stage.state} />
      </span>
      <span className="mt-3 text-sm font-semibold leading-5 text-ayati-ink">{stage.label}</span>
      <span className="mt-1 text-xs font-medium text-ayati-muted">{journeyCopy[locale].stateLabels[stage.state]}</span>
    </li>
  );
});
