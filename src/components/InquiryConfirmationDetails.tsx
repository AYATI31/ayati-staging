"use client";

import { useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { PreVisitClarityCard } from "@/components/PreVisitClarityCard";
import type { PatientJourneySnapshot } from "@/types";

export function InquiryConfirmationDetails({ reference }: { reference: string }) {
  const [patientJourney, setPatientJourney] = useState<PatientJourneySnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(reference));
  const [readError, setReadError] = useState("");

  useEffect(() => {
    let isCancelled = false;

    async function readPersistedInquiry() {
      try {
        const response = await fetch(`/api/patient/inquiries/${encodeURIComponent(reference)}`, {
          cache: "no-store"
        });
        const result = (await response.json()) as PatientJourneySnapshot & { error?: string };

        if (!isCancelled && response.ok && result.persisted) {
          setPatientJourney(result);
          setReadError("");
        } else if (!isCancelled) {
          setPatientJourney(null);
          setReadError(result.error ?? result.reason ?? "Inquiry was not found in Supabase.");
        }
      } catch {
        if (!isCancelled) {
          setPatientJourney(null);
          setReadError("Unable to retrieve inquiry from Supabase.");
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    if (reference) {
      void readPersistedInquiry();
    }

    return () => {
      isCancelled = true;
    };
  }, [reference]);

  const journey = patientJourney;

  if (isLoading) {
    return (
      <section className="rounded-md border border-ayati-line bg-white p-5">
        <h2 className="text-lg font-semibold text-ayati-ink">Loading inquiry details</h2>
        <p className="mt-2 text-sm leading-6 text-ayati-muted">AYATI is retrieving this inquiry from Supabase.</p>
      </section>
    );
  }

  if (!journey) {
    return (
      <section className="rounded-md border border-ayati-line bg-white p-5">
        <h2 className="text-lg font-semibold text-ayati-ink">Inquiry details</h2>
        <p className="mt-2 text-sm leading-6 text-ayati-muted">
          {readError || "The reference was created, but the live Supabase record could not be retrieved."}
        </p>
      </section>
    );
  }

  return (
    <div className="grid gap-5">
      <section className="rounded-md border border-ayati-line bg-white p-5">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-ayati-teal" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-ayati-ink">Saved inquiry details</h2>
        </div>

        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-md bg-ayati-warm p-3">
            <dt className="font-medium text-ayati-muted">Clinic</dt>
            <dd className="mt-1 font-semibold text-ayati-ink">{journey.clinicName}</dd>
          </div>
          <div className="rounded-md bg-ayati-warm p-3">
            <dt className="font-medium text-ayati-muted">Status</dt>
            <dd className="mt-1 font-semibold text-ayati-ink">{journey.currentStatus}</dd>
          </div>
          <div className="rounded-md bg-ayati-warm p-3">
            <dt className="font-medium text-ayati-muted">Language</dt>
            <dd className="mt-1 font-semibold text-ayati-ink">{journey.preferredLanguage ?? "Not stated"}</dd>
          </div>
          <div className="rounded-md bg-ayati-warm p-3">
            <dt className="font-medium text-ayati-muted">Urgency</dt>
            <dd className="mt-1 font-semibold text-ayati-ink">{journey.urgency ?? "Not stated"}</dd>
          </div>
        </dl>

        <div className="mt-4 rounded-md bg-ayati-mint p-4">
          <p className="text-sm font-semibold text-ayati-teal">Next best patient action</p>
          <p className="mt-2 text-sm leading-6 text-ayati-ink">{journey.nextBestPatientAction}</p>
        </div>
      </section>

      <PreVisitClarityCard
        clinicName={journey.clinicName}
        preferredLanguage={journey.preferredLanguage ?? "English"}
        reference={reference}
        serviceInterest={journey.serviceInterest ?? journey.mainConcern}
        urgency={journey.urgency ?? "Routine"}
      />
    </div>
  );
}
