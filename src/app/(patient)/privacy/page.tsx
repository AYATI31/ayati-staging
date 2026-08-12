import type { Metadata } from "next";
import { AlertTriangle, FileText, Shield } from "lucide-react";
import { Disclaimer } from "@/components/Disclaimer";
import { SectionHeading } from "@/components/SectionHeading";

export const metadata: Metadata = {
  title: "Privacy & Disclaimer",
  description: "Privacy, disclaimer, and product boundary notes for AYATI healthcare confidence."
};

const boundaries = [
  "AYATI is not an EMR.",
  "It does not store clinical records.",
  "It does not give medical advice, diagnosis, or treatment.",
  "It does not rank clinics by medical superiority.",
  "It helps patients and caregivers navigate options, coordinate next steps, and prepare for visits."
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <SectionHeading eyebrow="Privacy & disclaimer" title="Clear boundaries help patients trust AYATI">
        <p>AYATI coordinates healthcare next steps. It does not replace licensed healthcare professionals.</p>
      </SectionHeading>

      <section className="mt-8 rounded-md border border-ayati-line bg-white p-6">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-ayati-coral" aria-hidden="true" />
          <h2 className="text-2xl font-semibold text-ayati-ink">Medical disclaimer</h2>
        </div>
        <div className="mt-4">
          <Disclaimer />
        </div>
      </section>

      <section className="mt-6 rounded-md border border-ayati-line bg-white p-6">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-ayati-teal" aria-hidden="true" />
          <h2 className="text-2xl font-semibold text-ayati-ink">Product boundaries</h2>
        </div>
        <ul className="mt-4 grid gap-3 text-base leading-7 text-ayati-muted">
          {boundaries.map((boundary) => (
            <li key={boundary} className="rounded-md bg-ayati-paper px-4 py-3">
              {boundary}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6 grid gap-4 md:grid-cols-2">
        <article className="rounded-md border border-ayati-line bg-white p-5">
          <Shield className="h-6 w-6 text-ayati-blue" aria-hidden="true" />
          <h2 className="mt-4 text-lg font-semibold text-ayati-ink">Operational context</h2>
          <p className="mt-2 text-sm leading-6 text-ayati-muted">
            AYATI stores coordination context only: inquiry status, appointment status, language, insurance/payment context, and preparation needs.
          </p>
        </article>
        <article className="rounded-md border border-ayati-line bg-white p-5">
          <FileText className="h-6 w-6 text-ayati-blue" aria-hidden="true" />
          <h2 className="mt-4 text-lg font-semibold text-ayati-ink">Pre-visit forms</h2>
          <p className="mt-2 text-sm leading-6 text-ayati-muted">
            Pre-visit summaries help clinics understand patient intent before the first call. They are not diagnosis, treatment notes, prescriptions, or clinical records.
          </p>
        </article>
      </section>
    </div>
  );
}
