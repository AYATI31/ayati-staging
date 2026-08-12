import { Check, Circle, Dot, MapPin } from "lucide-react";
import { clsx } from "clsx";

export type LockedJourneyStage =
  | "inquiry_sent"
  | "clinic_reviewing"
  | "appointment_offered"
  | "appointment_confirmed"
  | "care_completed";

export const lockedJourneyStages: Array<{ id: LockedJourneyStage; label: string }> = [
  { id: "inquiry_sent", label: "Request received" },
  { id: "clinic_reviewing", label: "Clinic reviewing" },
  { id: "appointment_offered", label: "Appointment offered" },
  { id: "appointment_confirmed", label: "Appointment confirmed" },
  { id: "care_completed", label: "Care completed" }
];

export function lockedJourneyStageIndex(stage: LockedJourneyStage) {
  return lockedJourneyStages.findIndex((item) => item.id === stage);
}

function dotClasses({
  complete,
  current,
  offeredWaiting
}: {
  complete: boolean;
  current: boolean;
  offeredWaiting: boolean;
}) {
  if (offeredWaiting) return "border-ayati-coral bg-white text-ayati-coral ring-4 ring-[#FFF0E8] motion-safe:animate-pulse motion-reduce:animate-none";
  if (complete) return "border-ayati-teal bg-ayati-teal text-white";
  if (current) return "border-blue-700 bg-blue-700 text-white ring-4 ring-blue-50";
  return "border-ayati-line bg-white text-ayati-muted";
}

function DotIcon({
  complete,
  current
}: {
  complete: boolean;
  current: boolean;
}) {
  if (complete) return <Check className="h-4 w-4" aria-hidden="true" />;
  if (current) return <MapPin className="h-4 w-4" aria-hidden="true" />;
  return <Circle className="h-3.5 w-3.5" aria-hidden="true" />;
}

export function TimelineDots({
  currentStage,
  direction = "ltr",
  onStageSelect,
  selectedStage
}: {
  currentStage: LockedJourneyStage;
  direction?: "ltr" | "rtl";
  onStageSelect?: (stage: LockedJourneyStage) => void;
  selectedStage?: LockedJourneyStage;
}) {
  const currentIndex = Math.max(0, lockedJourneyStageIndex(currentStage));
  const stages = direction === "rtl" ? [...lockedJourneyStages].reverse() : lockedJourneyStages;
  const interactive = Boolean(onStageSelect);

  return (
    <div className="overflow-x-auto pb-1" dir={direction}>
      <div className="relative min-w-[560px]">
        <div aria-hidden="true" className="absolute left-10 right-10 top-5 border-t border-dotted border-ayati-line" />
        <ol className="relative grid grid-cols-5 gap-2" role="list">
          {stages.map((stage) => {
            const index = lockedJourneyStageIndex(stage.id);
            const isCurrent = index === currentIndex;
            const isComplete = index < currentIndex;
            const isOfferedWaiting = isCurrent && stage.id === "appointment_offered";
            const stateLabel = isComplete ? "Completed" : isCurrent ? "Current" : "Upcoming";
            const isSelected = selectedStage === stage.id;

            const marker = (
              <span
                className={clsx(
                  "flex h-10 w-10 items-center justify-center rounded-full border-2 text-sm font-medium",
                  dotClasses({
                    complete: isComplete,
                    current: isCurrent,
                    offeredWaiting: isOfferedWaiting
                  })
                )}
              >
                <DotIcon complete={isComplete} current={isCurrent} />
              </span>
            );

            return (
              <li
                aria-current={isCurrent ? "step" : undefined}
                aria-label={`${stateLabel}: ${stage.label}`}
                className="z-10 grid justify-items-center text-center"
                key={stage.id}
              >
                {interactive ? (
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onStageSelect?.(stage.id)}
                    className="focus-ring grid min-h-11 justify-items-center rounded-md"
                  >
                    {marker}
                  </button>
                ) : (
                  marker
                )}
                <span className="mt-2 text-xs font-medium leading-4 text-ayati-ink">{stage.label}</span>
                {isCurrent ? (
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                    <Dot className="h-3 w-3" aria-hidden="true" />
                    Current
                  </span>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
