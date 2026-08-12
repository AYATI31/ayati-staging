"use client";

import { useMemo, useState } from "react";
import { CalendarClock, HelpCircle, MessageCircle, RefreshCcw, ShieldCheck } from "lucide-react";
import type { Inquiry } from "@/types";

type PreVisitClarityCardProps = {
  reference?: string;
  clinicName?: string;
  serviceInterest?: string;
  urgency?: Inquiry["urgency"];
  preferredLanguage?: string;
};

type ActiveAction = "confirm" | "reschedule" | "question" | null;

function timingForUrgency(urgency?: Inquiry["urgency"]) {
  if (urgency === "Urgent") {
    return "Now or same day. If symptoms feel severe, rapidly worsening, or unsafe, contact emergency services.";
  }

  if (urgency === "Soon") {
    return "As soon as the clinic can respond, ideally within the next few days.";
  }

  return "Before your first call or scheduled visit.";
}

export function PreVisitClarityCard({
  reference,
  clinicName,
  serviceInterest,
  urgency = "Routine",
  preferredLanguage = "English"
}: PreVisitClarityCardProps) {
  const [activeAction, setActiveAction] = useState<ActiveAction>(null);
  const [note, setNote] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const storageKey = reference ? `ayati_pre_visit_clarity_${reference}` : "";

  const clarity = useMemo(
    () => ({
      nextStep: clinicName
        ? `Wait for ${clinicName} to review your inquiry and confirm the right first step.`
        : "Choose a suitable clinic and send a clear inquiry.",
      whyThisMatters:
        "Clear information helps the clinic route your request, confirm language support, and reduce back-and-forth before the first call.",
      when: timingForUrgency(urgency),
      howToPrepare: [
        "Keep your inquiry reference available.",
        "Prepare Emirates ID, insurance details, and any relevant reports if available.",
        `Ask for support in ${preferredLanguage || "your preferred language"} if anything is unclear.`
      ],
      whatToExpect:
        "The clinic may confirm the service needed, insurance/payment details, first available timing, and whether reports are needed before the visit.",
      whenToAskForHelp:
        "Ask for help if symptoms worsen, instructions are unclear, insurance or cost is confusing, or you need to change the appointment timing."
    }),
    [clinicName, preferredLanguage, urgency]
  );

  const persistAction = (message: string) => {
    setSavedMessage(message);
    if (storageKey) {
      window.localStorage.setItem(storageKey, message);
    }
  };

  const saveNote = () => {
    const label = activeAction === "reschedule" ? "Reschedule request saved" : "Question saved";
    const message = note.trim() ? `${label}: ${note.trim()}` : label;
    persistAction(message);
    setActiveAction(null);
    setNote("");
  };

  return (
    <section className="rounded-md border border-ayati-line bg-white p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-ayati-mint text-ayati-teal">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-semibold uppercase tracking-normal text-ayati-teal">Pre-visit clarity</p>
          <h2 className="mt-1 text-xl font-semibold text-ayati-ink">AYATI helps you understand the right next step.</h2>
          <p className="mt-2 text-sm leading-6 text-ayati-muted">This is guidance, not a diagnosis.</p>
        </div>
      </div>

      <dl className="mt-5 grid gap-3 text-sm">
        <div className="rounded-md bg-ayati-warm p-4">
          <dt className="font-semibold text-ayati-ink">Next step</dt>
          <dd className="mt-1 leading-6 text-ayati-muted">{clarity.nextStep}</dd>
        </div>
        <div className="rounded-md bg-ayati-warm p-4">
          <dt className="font-semibold text-ayati-ink">Why this matters</dt>
          <dd className="mt-1 leading-6 text-ayati-muted">{clarity.whyThisMatters}</dd>
        </div>
        <div className="rounded-md bg-ayati-warm p-4">
          <dt className="font-semibold text-ayati-ink">When</dt>
          <dd className="mt-1 leading-6 text-ayati-muted">{clarity.when}</dd>
        </div>
        <div className="rounded-md bg-ayati-warm p-4">
          <dt className="font-semibold text-ayati-ink">How to prepare</dt>
          <dd className="mt-2">
            <ul className="grid gap-2 leading-6 text-ayati-muted">
              {clarity.howToPrepare.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </dd>
        </div>
        <div className="rounded-md bg-ayati-warm p-4">
          <dt className="font-semibold text-ayati-ink">What to expect</dt>
          <dd className="mt-1 leading-6 text-ayati-muted">{clarity.whatToExpect}</dd>
        </div>
        <div className="rounded-md bg-ayati-warm p-4">
          <dt className="font-semibold text-ayati-ink">When to ask for help</dt>
          <dd className="mt-1 leading-6 text-ayati-muted">{clarity.whenToAskForHelp}</dd>
        </div>
      </dl>

      {serviceInterest ? <p className="mt-4 text-sm leading-6 text-ayati-muted">Inquiry topic: {serviceInterest}</p> : null}

      <div className="mt-5 grid gap-2 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => persistAction("Preparation confirmed. Keep this summary ready for the clinic.")}
          className="focus-ring inline-flex items-center justify-center gap-2 rounded-md bg-ayati-teal px-4 py-3 text-sm font-semibold text-white hover:bg-[#0B5552]"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Confirm
        </button>
        <button
          type="button"
          onClick={() => setActiveAction("reschedule")}
          className="focus-ring inline-flex items-center justify-center gap-2 rounded-md border border-ayati-line bg-white px-4 py-3 text-sm font-semibold text-ayati-ink hover:border-ayati-teal"
        >
          <RefreshCcw className="h-4 w-4" aria-hidden="true" />
          Reschedule
        </button>
        <button
          type="button"
          onClick={() => setActiveAction("question")}
          className="focus-ring inline-flex items-center justify-center gap-2 rounded-md border border-ayati-line bg-white px-4 py-3 text-sm font-semibold text-ayati-ink hover:border-ayati-teal"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          Ask a question
        </button>
      </div>

      {activeAction ? (
        <div className="mt-4 rounded-md border border-ayati-line bg-ayati-warm p-4">
          <label className="grid gap-2 text-sm font-semibold text-ayati-ink">
            {activeAction === "reschedule" ? "Preferred timing" : "Question for the clinic"}
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              placeholder={activeAction === "reschedule" ? "Example: mornings next week" : "Example: Can I speak to someone in Arabic?"}
              className="focus-ring rounded-md border border-ayati-line bg-white px-3 py-3 text-sm font-normal text-ayati-ink"
            />
          </label>
          <button
            type="button"
            onClick={saveNote}
            className="focus-ring mt-3 inline-flex items-center justify-center gap-2 rounded-md bg-ayati-teal px-4 py-3 text-sm font-semibold text-white hover:bg-[#0B5552]"
          >
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            Save
          </button>
        </div>
      ) : null}

      {savedMessage ? (
        <div className="mt-4 flex items-start gap-2 rounded-md bg-ayati-mint p-3 text-sm leading-6 text-ayati-ink">
          <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-ayati-teal" aria-hidden="true" />
          <p>{savedMessage}</p>
        </div>
      ) : null}
    </section>
  );
}
