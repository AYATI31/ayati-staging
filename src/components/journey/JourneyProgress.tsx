"use client";

import { useEffect, useRef } from "react";
import { Milestone } from "@/components/journey/Milestone";
import { journeyCopy } from "@/lib/i18n/journey";
import type { FormattedPatientJourney } from "@/types";

type JourneyProgressProps = {
  confidence: FormattedPatientJourney;
};

export function JourneyProgress({ confidence }: JourneyProgressProps) {
  const activeRef = useRef<HTMLLIElement | null>(null);
  const copy = journeyCopy[confidence.locale];

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    activeRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "nearest",
      inline: "center"
    });
  }, [confidence.journeyStatus, confidence.locale]);

  return (
    <section aria-labelledby="journey-progress-heading" className="rounded-md border border-ayati-line bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-normal text-ayati-teal">{copy.ui.journeyProgress}</p>
          <h2 id="journey-progress-heading" className="mt-1 text-xl font-semibold text-ayati-ink">
            {copy.ui.whereYouAreNow}
          </h2>
        </div>
        <p className="text-sm leading-6 text-ayati-muted">{confidence.goalLabel}</p>
      </div>

      <div className="mt-6 overflow-x-auto overscroll-x-contain pb-2" aria-label="AYATI journey progress rail">
        <div className="relative min-w-[680px]">
          <div aria-hidden="true" className="absolute left-8 right-8 top-6 h-0.5 bg-ayati-line" />
          <ol className="relative flex snap-x snap-mandatory items-start gap-0" role="list">
            {confidence.confidenceRailStages.map((stage) => (
              <Milestone
                key={stage.id}
                locale={confidence.locale}
                stage={stage}
                ref={stage.state === "current" ? activeRef : undefined}
              />
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
