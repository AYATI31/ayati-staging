import type { Metadata } from "next";
import { PatientTrackForm } from "@/components/PatientTrackForm";

export const metadata: Metadata = {
  title: "Track My Care",
  description: "Track an AYATI care request using phone number and reference number."
};

export default function PatientTrackPage() {
  return (
    <div className="mx-auto grid min-h-[calc(100vh-104px)] max-w-xl content-center gap-5 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <p className="text-sm font-medium uppercase tracking-normal text-ayati-teal">My Care</p>
        <h1 className="mt-2 text-4xl font-medium text-ayati-ink">Track My Care</h1>
      </div>
      <PatientTrackForm />
    </div>
  );
}
