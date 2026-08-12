import { HelpCircle, Info, ShieldCheck } from "lucide-react";
import { JourneyFeed } from "@/components/journey/JourneyFeed";
import { PatientJourneyActionRail } from "@/components/PatientJourneyActionRail";
import type { LockedJourneyStage } from "@/components/TimelineDots";
import { getPatientJourneyDisclaimer } from "@/lib/supabase/patient-journey";
import { PilotPageEvent } from "@/components/PilotPageEvent";
import type { FormattedPatientJourney, PatientJourneySnapshot } from "@/types";

function formatDateTime(value?: string) {
  if (!value) return "Pending";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Pending";
  }

  const iso = date.toISOString();
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 16)}`;
}

function primaryActionLabel(confidence?: FormattedPatientJourney) {
  if (!confidence) return "Check Status";
  if (!confidence.needsPatientAction) return "Nothing Needed";
  if (confidence.headline.toLowerCase().includes("insurance")) return "Share insurance";
  if (confidence.headline.toLowerCase().includes("appointment option")) return "Confirm appointment";
  if (confidence.headline.toLowerCase().includes("waiting")) return "Reply to clinic";
  return "Contact clinic";
}

function nextStepTitle(confidence: FormattedPatientJourney | undefined, fallback: string) {
  if (!confidence) return fallback;
  if (confidence.locale === "ar") return confidence.currentMilestoneLabel;

  if (!confidence.needsPatientAction) return statusTitle(confidence, fallback);
  if (confidence.headline.toLowerCase().includes("insurance")) return "Share insurance details";
  if (confidence.headline.toLowerCase().includes("appointment option")) return "Confirm your appointment";
  if (confidence.headline.toLowerCase().includes("waiting")) return "Reply to the clinic";
  return confidence.nextAction;
}

function statusTitle(confidence: FormattedPatientJourney | undefined, fallback: string) {
  if (!confidence) return fallback;
  if (confidence.locale === "ar") return confidence.currentMilestoneLabel;

  const headline = confidence.headline.toLowerCase();
  if (headline.includes("insurance")) return "Insurance Needed";
  if (headline.includes("appointment option")) return "Appointment offered";
  if (headline.includes("confirmed") || confidence.journeyStatus === "BOOKED") return "Booked";
  if (headline.includes("complete") || confidence.journeyStatus === "CLOSED") return "Complete";
  if (headline.includes("received") || confidence.journeyStatus === "RECEIVED") return "Request Received";
  if (confidence.journeyStatus === "REVIEWING") return "Reviewing";
  return confidence.currentMilestoneLabel;
}

function needToKnowItems(journey: PatientJourneySnapshot) {
  return [
    ["Doctor", "Clinic team"],
    ["Clinic", journey.clinicName],
    ["Insurance", journey.timeline.some((item) => item.eventKey === "insurance_requested") ? "Needed" : journey.preferredLanguage ? "Check if needed" : "Pending"],
    ["Estimated cost", "Confirm with clinic"],
    ["Language", journey.preferredLanguage ?? "English"],
    ["Preparation", journey.confidence?.journeyStatus === "BOOKED" ? "Review before visit" : "Wait for clinic"]
  ].slice(0, 6);
}

function lockedStageForConfidence(confidence?: FormattedPatientJourney): LockedJourneyStage {
  if (!confidence) return "inquiry_sent";

  if (confidence.journeyStatus === "BOOKED") return "appointment_confirmed";
  if (confidence.journeyStatus === "CLOSED" || confidence.journeyStatus === "VISIT_COMPLETED" || confidence.journeyStatus === "FOLLOW_UP") {
    return "care_completed";
  }

  if (confidence.headline.toLowerCase().includes("appointment option")) {
    return "appointment_offered";
  }

  if (confidence.journeyStatus === "RECEIVED") return "inquiry_sent";
  return "clinic_reviewing";
}

export function PatientJourneyStatusView({ journey }: { journey: PatientJourneySnapshot }) {
  const confidence = journey.confidence;
  const timeline = confidence?.patientSafeTimeline ?? journey.timeline;
  const actionLabel = primaryActionLabel(confidence);
  const currentStage = lockedStageForConfidence(confidence);
  const isAppointmentOffer = currentStage === "appointment_offered" && confidence?.needsPatientAction;
  const careAction = journey.careAction;
  const currentAction = careAction?.current;
  const topTitle = currentAction?.title ?? nextStepTitle(confidence, journey.currentStatus);
  const topReason = currentAction?.patientInstruction ?? confidence?.currentExplanation ?? journey.reassuranceCopy;
  const metaItems = [
    ["When", confidence?.lastUpdatedAt ? formatDateTime(confidence.lastUpdatedAt) : "Pending"],
    ["Clinic", journey.clinicName],
    ["Language", journey.preferredLanguage ?? "English"],
    ["Insurance", timeline.some((item) => item.eventKey === "insurance_requested") ? "Needed" : "Check if needed"]
  ];

  return (
    <main className="grid gap-4" dir={confidence?.direction ?? "ltr"} lang={confidence?.locale ?? "en"}>
      <PilotPageEvent eventName="journey_opened" reference={journey.reference} surface="patient" />
      <section aria-live="polite" className="rounded-md bg-white p-5 shadow-sm ring-1 ring-ayati-line">
        <p className="text-sm font-medium uppercase tracking-normal text-ayati-teal">Next step</p>
        <h1 className="mt-2 text-4xl font-medium leading-tight text-ayati-ink">{topTitle}</h1>
        <p className="mt-2 text-base font-medium leading-7 text-ayati-muted">{topReason}</p>
        <dl className="mt-4 grid gap-2 sm:grid-cols-4">
          <div className="rounded-md bg-ayati-warm px-3 py-2">
            <dt className="text-xs font-medium uppercase tracking-normal text-ayati-muted">Concern</dt>
            <dd className="mt-1 truncate text-sm font-medium text-ayati-ink">{journey.mainConcern}</dd>
          </div>
          {metaItems.map(([label, value]) => (
            <div key={label} className="rounded-md bg-ayati-warm px-3 py-2">
              <dt className="text-xs font-medium uppercase tracking-normal text-ayati-muted">{label}</dt>
              <dd className="mt-1 text-sm font-medium text-ayati-ink">
                <bdi dir={label === "When" ? "ltr" : undefined}>{value}</bdi>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <PatientJourneyActionRail
        actionLabel={!isAppointmentOffer && confidence?.needsPatientAction ? actionLabel : undefined}
        careActionId={currentAction?.id}
        currentStage={currentStage}
        direction={confidence?.direction}
        isAppointmentOffer={Boolean(isAppointmentOffer)}
        needsPatientAction={Boolean(confidence?.needsPatientAction)}
        reference={journey.reference}
        statusText={confidence?.currentExplanation ?? journey.reassuranceCopy}
      />

      <details className="rounded-md border border-ayati-line bg-white p-5 shadow-sm">
        <summary className="focus-ring cursor-pointer text-lg font-medium text-ayati-ink">Updates</summary>
        <JourneyFeed
          emptyText="Journey updates appear here."
          items={timeline.map((item) => ({
            detail: item.description,
            id: item.id,
            time: formatDateTime(item.createdAt),
            title: item.label
          }))}
          title="Updates"
        />
      </details>

      <details className="rounded-md border border-ayati-line bg-white p-5 shadow-sm">
        <summary className="focus-ring cursor-pointer text-lg font-medium text-ayati-ink">Details</summary>
        <div className="mt-4 flex items-center gap-2">
          <Info className="h-5 w-5 text-blue-700" aria-hidden="true" />
          <h2 className="text-lg font-medium text-ayati-ink">Need To Know</h2>
        </div>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {needToKnowItems(journey).map(([label, value]) => (
            <div key={label} className="rounded-md bg-ayati-warm p-3">
              <dt className="text-xs font-medium uppercase tracking-normal text-ayati-muted">{label}</dt>
              <dd className="mt-1 text-sm font-medium text-ayati-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </details>

      <details id="support" className="rounded-md border border-ayati-line bg-white p-5 shadow-sm">
        <summary className="focus-ring cursor-pointer text-lg font-medium text-ayati-ink">Support</summary>
        <div className="mt-4 grid gap-3">
          <div className="flex min-h-11 items-center gap-2 rounded-md border border-ayati-line px-3 py-2 text-sm font-medium text-ayati-muted">
            <HelpCircle className="h-4 w-4 text-gray-600" aria-hidden="true" />
            Verified clinic contact details appear with the appointment confirmation.
          </div>
        </div>
        <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-ayati-muted">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ayati-teal" aria-hidden="true" />
          {getPatientJourneyDisclaimer()}
        </p>
      </details>
    </main>
  );
}
