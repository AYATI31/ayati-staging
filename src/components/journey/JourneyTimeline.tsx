import { Clock3 } from "lucide-react";
import { journeyCopy } from "@/lib/i18n/journey";
import { TimelineCard } from "@/components/ui/confidence";
import type { PatientJourneyLocale, PatientJourneyTimelineItem } from "@/types";

type JourneyTimelineProps = {
  currentEventId?: string;
  locale?: PatientJourneyLocale;
  timeline: PatientJourneyTimelineItem[];
};

function formatDateTime(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Pending";
  }

  const iso = date.toISOString();
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 16)}`;
}

export function JourneyTimeline({ currentEventId, locale = "en", timeline }: JourneyTimelineProps) {
  const copy = journeyCopy[locale];
  const activeId = currentEventId ?? timeline.at(-1)?.id;
  const activeIndex = Math.max(0, timeline.findIndex((event) => event.id === activeId));

  return (
    <section aria-labelledby="journey-timeline-heading" className="rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line">
      <div className="flex items-center gap-2">
        <Clock3 className="h-5 w-5 text-blue-700" aria-hidden="true" />
        <h2 id="journey-timeline-heading" className="text-lg font-medium text-ayati-ink">
          {copy.ui.updates}
        </h2>
      </div>
      <ol className="mt-4 grid gap-2" role="list">
        {timeline.map((item, index) => {
          const isCurrent = item.id === activeId;

          return (
            <TimelineCard
              current={isCurrent}
              currentLabel={locale === "ar" ? copy.stateLabels.current : "Current"}
              detail={item.description}
              done={index < activeIndex}
              key={item.id}
              time={formatDateTime(item.createdAt)}
              title={item.label}
            />
          );
        })}
      </ol>
    </section>
  );
}
