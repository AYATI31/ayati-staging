import type { Metadata } from "next";
import { Suspense } from "react";
import { Disclaimer } from "@/components/Disclaimer";
import { HelpMeChooseFlow } from "@/components/HelpMeChooseFlow";
import { SectionHeading } from "@/components/SectionHeading";

export const metadata: Metadata = {
  title: "Help Me Choose",
  description: "A simple guided flow that helps patients find practical clinic options without giving medical advice."
};

export default function HelpMeChoosePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <SectionHeading eyebrow="Help me choose" title="Answer six questions. Understand the right next step.">
        <p>
          This is guidance, not a diagnosis. AYATI helps you understand the right next step and prepare a clear inquiry before the first call.
        </p>
      </SectionHeading>
      <div className="mt-8">
        <Suspense fallback={<div className="rounded-md border border-ayati-line bg-white p-6 text-ayati-muted">Loading guidance...</div>}>
          <HelpMeChooseFlow />
        </Suspense>
      </div>
      <div className="mt-8">
        <Disclaimer />
      </div>
    </div>
  );
}
