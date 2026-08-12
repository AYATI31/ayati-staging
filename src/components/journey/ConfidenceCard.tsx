import { CalendarClock, CheckCircle2, Info, ShieldCheck } from "lucide-react";
import { clsx } from "clsx";
import { JourneyStatusBadge } from "@/components/journey/JourneyStatusBadge";
import { journeyCopy } from "@/lib/i18n/journey";
import type { FormattedPatientJourney } from "@/types";

type ConfidenceCardProps = {
  confidence: FormattedPatientJourney;
};

function formatDateTime(value?: string) {
  if (!value) return "Not available yet";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available yet";
  }

  const iso = date.toISOString();
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} ${iso.slice(11, 16)}`;
}

function ownershipTone(ownership: FormattedPatientJourney["ownership"]) {
  if (ownership === "patient") return "border-[#FFD4C6] bg-[#FFF0E8] text-ayati-coral";
  if (ownership === "clinic") return "border-ayati-line bg-ayati-mint text-ayati-teal";
  return "border-ayati-line bg-ayati-paper text-ayati-muted";
}

export function ConfidenceCard({ confidence }: ConfidenceCardProps) {
  const currentStage = confidence.confidenceRailStages.find((stage) => stage.state === "current");
  const copy = journeyCopy[confidence.locale];

  return (
    <section
      aria-labelledby="confidence-card-heading"
      aria-live="polite"
      className="rounded-md border border-ayati-line bg-white p-5 shadow-sm"
      role="status"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-normal text-ayati-teal">{copy.ui.currentPosition}</p>
          <h2 id="confidence-card-heading" className="mt-2 text-2xl font-semibold leading-tight text-ayati-ink">
            {confidence.currentMilestoneLabel}
          </h2>
          <p className="mt-2 max-w-2xl text-base leading-7 text-ayati-muted">{confidence.currentExplanation}</p>
        </div>
        {currentStage ? (
          <JourneyStatusBadge
            label={journeyCopy[confidence.locale].stateLabels[currentStage.state]}
            state={currentStage.state}
          />
        ) : null}
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-3">
        <div className={clsx("rounded-md border p-4", ownershipTone(confidence.ownership))}>
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold">{confidence.ownershipLabel}</p>
              <p className="mt-1 text-sm leading-6 text-ayati-muted">{confidence.ownershipDescription}</p>
            </div>
          </div>
        </div>

        <div className="rounded-md border border-ayati-line bg-ayati-warm p-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-ayati-teal" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-ayati-ink">
                {confidence.needsPatientAction ? copy.ui.actionNeeded : copy.ui.noActionNeeded}
              </p>
              <p className="mt-1 text-sm leading-6 text-ayati-muted">{confidence.nextAction}</p>
            </div>
          </div>
        </div>

        <div className="rounded-md border border-ayati-line bg-ayati-paper p-4">
          <div className="flex items-start gap-3">
            <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-ayati-blue" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-ayati-ink">{copy.ui.lastUpdated}</p>
              <p className="mt-1 text-sm leading-6 text-ayati-muted">
                <bdi dir="ltr">{formatDateTime(confidence.lastUpdatedAt)}</bdi>
              </p>
            </div>
          </div>
        </div>
      </div>

      {confidence.nextMilestoneLabel ? (
        <div className="mt-4 flex items-start gap-3 rounded-md border border-ayati-line bg-ayati-mint p-4">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-ayati-teal" aria-hidden="true" />
          <p className="text-sm leading-6 text-ayati-muted">
            {copy.ui.nextExpectedMilestone}: <span className="font-semibold text-ayati-ink">{confidence.nextMilestoneLabel}</span>
          </p>
        </div>
      ) : null}
    </section>
  );
}
