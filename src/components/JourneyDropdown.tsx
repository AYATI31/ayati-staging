"use client";

import { type ReactNode, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { OwnershipChip } from "@/components/journey/OwnershipChip";
import {
  TimelineDots,
  lockedJourneyStages,
  type LockedJourneyStage
} from "@/components/TimelineDots";
import type { PatientJourneyOwnership } from "@/types";

type StageDetail = {
  detail: string;
  id: LockedJourneyStage;
  time?: string;
};

export function JourneyDropdown({
  action,
  actionHref = "#support",
  actionLabel,
  children,
  currentStage,
  defaultOpen = false,
  direction = "ltr",
  ownership,
  stageDetails,
  statusText,
  title = "Journey"
}: {
  action?: ReactNode;
  actionHref?: string;
  actionLabel?: string;
  children?: ReactNode;
  currentStage: LockedJourneyStage;
  defaultOpen?: boolean;
  direction?: "ltr" | "rtl";
  ownership: PatientJourneyOwnership;
  stageDetails?: StageDetail[];
  statusText: string;
  title?: string;
}) {
  const [selectedStage, setSelectedStage] = useState<LockedJourneyStage>(currentStage);
  const selectedDetail = useMemo(() => {
    return stageDetails?.find((item) => item.id === selectedStage);
  }, [selectedStage, stageDetails]);
  const shouldShowAction = Boolean((action || actionLabel) && ownership === "patient");

  return (
    <details
      className="rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line"
      dir={direction}
      open={defaultOpen ? true : undefined}
    >
      <summary className="focus-ring flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-md">
        <span className="min-w-0">
          <span className="block text-lg font-medium text-ayati-ink">{title}</span>
          <span className="mt-1 block truncate text-sm font-medium text-ayati-muted">{statusText}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <OwnershipChip ownership={ownership} />
          <ChevronDown className="h-4 w-4 text-ayati-muted" aria-hidden="true" />
        </span>
      </summary>

      <div className="mt-5 grid gap-4">
        <TimelineDots
          currentStage={currentStage}
          direction={direction}
          onStageSelect={setSelectedStage}
          selectedStage={selectedStage}
        />

        <div className="rounded-md bg-ayati-warm p-3">
          <p className="text-sm font-medium text-ayati-ink">
            {lockedJourneyStages.find((stage) => stage.id === selectedStage)?.label ?? "Journey step"}
          </p>
          {selectedDetail?.time ? (
            <p className="mt-1 text-xs font-medium text-ayati-muted">
              <bdi dir="ltr">{selectedDetail.time}</bdi>
            </p>
          ) : null}
          <p className="mt-2 text-sm font-medium leading-6 text-ayati-muted">
            {selectedDetail?.detail ?? "Details will appear when this step is reached."}
          </p>
        </div>

        {shouldShowAction ? (
          action ?? (
            <a
              href={actionHref}
              className="focus-ring inline-flex min-h-11 w-fit items-center justify-center rounded-full bg-ayati-teal px-5 py-3 text-sm font-medium text-white hover:bg-[#0B5552]"
            >
              {actionLabel}
            </a>
          )
        ) : (
          <p className="text-sm font-medium text-ayati-muted">Nothing needed right now</p>
        )}

        {children}
      </div>
    </details>
  );
}
