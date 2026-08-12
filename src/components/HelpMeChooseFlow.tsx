"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CalendarClock, HelpCircle, RotateCcw } from "lucide-react";
import { availableInsurances, availableLanguages, availableLocations } from "@/data/seed";
import { generatePreVisitSummary, getSuggestedCareCategories, recommendClinics, type ChoiceAnswers } from "@/lib/clinic-utils";
import { CapsuleInput } from "@/components/CapsuleInput";
import { RoundedDropdown } from "@/components/ui/confidence";

const defaultAnswers: ChoiceAnswers = {
  whatHappened: "",
  startedAt: "",
  urgency: "Routine",
  city: "",
  language: "",
  insuranceProvider: ""
};

const startOptions = ["Today", "A few days ago", "1-2 weeks ago", "More than a month ago", "Ongoing or recurring"];

function getInitialUrgency(value: string | null): ChoiceAnswers["urgency"] {
  return value === "Soon" || value === "Urgent" ? value : "Routine";
}

export function HelpMeChooseFlow() {
  const searchParams = useSearchParams();
  const [answers, setAnswers] = useState<ChoiceAnswers>(() => ({
    ...defaultAnswers,
    urgency: getInitialUrgency(searchParams.get("urgency"))
  }));
  const [submitted, setSubmitted] = useState(false);
  const [notes, setNotes] = useState("");

  const recommendations = useMemo(() => recommendClinics(answers), [answers]);
  const suggestedCategories = useMemo(() => getSuggestedCareCategories(answers.whatHappened), [answers.whatHappened]);
  const summary = useMemo(() => generatePreVisitSummary(answers), [answers]);
  const preVisitHref = useMemo(() => {
    const params = new URLSearchParams({
      concern: answers.whatHappened,
      duration: answers.startedAt,
      urgency: answers.urgency,
      language: answers.language || "English",
      insurance: answers.insuranceProvider || "Not stated"
    });

    if (recommendations[0]?.clinic.slug) {
      params.set("clinic", recommendations[0].clinic.slug);
    }

    return `/pre-visit?${params.toString()}`;
  }, [answers, recommendations]);

  const update = (key: keyof ChoiceAnswers, value: string) => {
    setAnswers((current) => ({ ...current, [key]: value }));
  };

  const isUnsafe = answers.urgency === "Urgent" && /unsafe|emergency|severe|can't breathe|cannot breathe|chest/i.test(`${answers.whatHappened} ${notes}`);
  const nextStep = isUnsafe
    ? {
        body: "If you feel unsafe or this may be an emergency, contact local emergency services now.",
        cta: "Call emergency",
        href: "tel:998",
        title: "Contact emergency services if unsafe"
      }
    : recommendations.length
      ? {
          body: "AYATI can prepare a short inquiry so the clinic understands the request before the first call.",
          cta: "Prepare inquiry",
          href: preVisitHref,
          title: "Prepare a clinic inquiry"
        }
      : {
          body: "Start with a broader search and choose a clinic that fits location, language, and payment needs.",
          cta: "Find care",
          href: "/discover",
          title: "Find a suitable clinic"
        };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(320px,0.8fr)]">
      <form
        className="h-fit rounded-md border border-ayati-line bg-white p-5"
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
        }}
      >
        <div className="flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-ayati-teal" aria-hidden="true" />
          <h2 className="text-2xl font-medium text-ayati-ink">Tell us what happened.</h2>
        </div>
        <p className="mt-2 text-sm font-medium text-ayati-muted">AYATI prepares the next step.</p>

        <div className="mt-5 grid gap-3">
          <CapsuleInput
            label="What happened?"
            onChange={(event) => update("whatHappened", event.target.value)}
            placeholder="Tooth pain, skin concern, eye check"
            required
            value={answers.whatHappened}
          />

          <RoundedDropdown
            label="Where are you?"
            onChange={(event) => update("city", event.target.value)}
            options={[{ label: "Any UAE city", value: "" }, ...availableLocations]}
            value={answers.city}
          />

          <RoundedDropdown
            label="Insurance/payment"
            onChange={(event) => update("insuranceProvider", event.target.value)}
            options={[
              { label: "Not sure yet", value: "" },
              "Cash/self-pay",
              ...availableInsurances.filter((insurance) => insurance !== "Self-pay")
            ]}
            value={answers.insuranceProvider}
          />
        </div>

        <details className="mt-4 rounded-md border border-ayati-line bg-ayati-paper p-4">
          <summary className="focus-ring cursor-pointer text-sm font-medium text-ayati-ink">More context</summary>
          <div className="mt-4 grid gap-3">
            <RoundedDropdown
              label="Language"
              onChange={(event) => update("language", event.target.value)}
              options={[{ label: "Any language", value: "" }, ...availableLanguages]}
              value={answers.language}
            />
            <RoundedDropdown
              label="Urgency"
              onChange={(event) => update("urgency", event.target.value)}
              options={["Routine", "Soon", "Urgent"]}
              value={answers.urgency}
            />
            <RoundedDropdown
              label="When it started"
              onChange={(event) => update("startedAt", event.target.value)}
              options={[{ label: "Not sure", value: "" }, ...startOptions]}
              value={answers.startedAt}
            />
            <CapsuleInput
              label="Notes"
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Language, access, or timing context"
              value={notes}
            />
          </div>
        </details>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <button
            type="submit"
            className="focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ayati-teal px-5 py-3 text-sm font-medium text-white hover:bg-[#0B5552]"
          >
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
            Show next step
          </button>
          <button
            type="button"
            onClick={() => {
              setAnswers(defaultAnswers);
              setNotes("");
              setSubmitted(false);
            }}
            className="focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-ayati-line bg-ayati-paper px-5 py-3 text-sm font-medium text-ayati-ink hover:border-ayati-teal"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Start over
          </button>
        </div>
      </form>

      <section className="h-fit rounded-md border border-ayati-line bg-white p-5">
        {!submitted ? (
          <div>
            <h2 className="text-2xl font-medium text-ayati-ink">Your next step will appear here.</h2>
            <p className="mt-3 text-sm font-medium leading-6 text-ayati-muted">This is guidance, not a diagnosis.</p>
          </div>
        ) : null}

        {submitted ? (
          <div className="grid gap-4">
            <div className="flex items-start gap-3">
              <CalendarClock className="mt-1 h-5 w-5 text-ayati-teal" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium uppercase tracking-normal text-ayati-muted">Next step</p>
                <h2 className="mt-1 text-3xl font-medium text-ayati-ink">{nextStep.title}</h2>
                <p className="mt-2 text-sm font-medium leading-6 text-ayati-muted">{nextStep.body}</p>
                <Link
                  href={nextStep.href}
                  className="focus-ring mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ayati-teal px-5 py-3 text-sm font-medium text-white hover:bg-[#0B5552]"
                >
                  {nextStep.cta}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
            <details className="rounded-md bg-ayati-paper p-4">
              <summary className="focus-ring cursor-pointer text-sm font-medium text-ayati-ink">Why</summary>
              <div className="mt-3 grid gap-3 text-sm font-medium leading-6 text-ayati-muted">
                <p>{summary}</p>
                <p>{suggestedCategories.slice(0, 3).join(" · ")}</p>
              </div>
            </details>
            </div>
        ) : null}
      </section>
    </div>
  );
}
