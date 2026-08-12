import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PatientJourneyStatusView } from "@/components/PatientJourneyStatusView";
import { PatientTrackForm } from "@/components/PatientTrackForm";
import { hasPatientInquiryAccess, PATIENT_ACCESS_COOKIE } from "@/lib/patient-access";
import { inferPatientJourneyLocale } from "@/lib/patient-journey/formatPatientJourney";
import { getPatientInquiryJourney, getPatientJourneyDisclaimer } from "@/lib/supabase/patient-journey";

type PatientInquiryPageProps = {
  params: Promise<{ reference: string }>;
  searchParams?: Promise<{ lang?: string; locale?: string }>;
};

export const metadata: Metadata = {
  title: "Patient Journey Status",
  description: "Patient-safe AYATI inquiry journey status."
};

export default async function PatientInquiryPage({ params, searchParams }: PatientInquiryPageProps) {
  const { reference } = await params;
  const query = await searchParams;
  const locale = inferPatientJourneyLocale(query?.locale ?? query?.lang);
  const cookieStore = await cookies();
  const hasAccess = hasPatientInquiryAccess(cookieStore.get(PATIENT_ACCESS_COOKIE)?.value, reference);

  if (!hasAccess) {
    return (
      <div className="mx-auto grid max-w-4xl gap-6 px-4 py-12 sm:px-6 lg:px-8">
        <section className="rounded-md border border-ayati-line bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-normal text-ayati-teal">Verification needed</p>
          <h1 className="mt-2 text-3xl font-semibold text-ayati-ink">Track this AYATI request.</h1>
          <p className="mt-3 text-sm leading-6 text-ayati-muted">
            For privacy, enter the phone number used in the inquiry before viewing the live status for{" "}
            <span className="font-semibold text-ayati-ink">{reference}</span>.
          </p>
        </section>
        <PatientTrackForm initialReference={reference} />
        <p className="rounded-md border border-ayati-line bg-ayati-paper p-4 text-sm leading-6 text-ayati-muted">
          {getPatientJourneyDisclaimer()}
        </p>
      </div>
    );
  }

  const journey = await getPatientInquiryJourney(reference, { locale });

  if (!journey.persisted) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <section className="rounded-md border border-ayati-line bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-normal text-ayati-teal">Inquiry status</p>
          <h1 className="mt-2 text-3xl font-semibold text-ayati-ink">Inquiry not found</h1>
          <p className="mt-3 text-sm leading-6 text-ayati-muted">
            {journey.reason ?? "Check your inquiry reference and try again from the tracking page."}
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <PatientJourneyStatusView journey={journey} />
    </div>
  );
}
