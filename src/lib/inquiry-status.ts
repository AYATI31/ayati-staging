import type { Database } from "@/lib/supabase/database.types";
import type { InquiryStatus } from "@/types";

type InquiryStatusValue = Database["public"]["Enums"]["inquiry_status"];

export const inquiryStatusOptions = [
  "New",
  "Contacted",
  "Needs more info",
  "Booked",
  "Not suitable",
  "Closed"
] as const satisfies readonly InquiryStatus[];

export const inquiryStatusToDatabase: Record<InquiryStatus, InquiryStatusValue> = {
  New: "new",
  Contacted: "contacted",
  "Needs more info": "needs_more_info",
  Booked: "booked",
  "Not suitable": "not_suitable",
  Closed: "closed"
};

export const inquiryStatusFromDatabase: Record<InquiryStatusValue, InquiryStatus> = {
  new: "New",
  contacted: "Contacted",
  needs_more_info: "Needs more info",
  booked: "Booked",
  not_suitable: "Not suitable",
  closed: "Closed"
};

export const inquiryStatusTone: Record<InquiryStatus, string> = {
  New: "bg-ayati-mint text-ayati-teal",
  Contacted: "bg-blue-50 text-ayati-blue",
  "Needs more info": "bg-orange-50 text-orange-700",
  Booked: "bg-emerald-50 text-emerald-700",
  "Not suitable": "bg-rose-50 text-rose-700",
  Closed: "bg-ayati-paper text-ayati-muted"
};

export const inquiryPipelineStages: Array<{ label: string; statuses: InquiryStatus[]; guidance: string }> = [
  { label: "New", statuses: ["New"], guidance: "Needs first contact and expectation setting." },
  { label: "Contacted", statuses: ["Contacted"], guidance: "Awaiting patient response or booking readiness." },
  { label: "Needs info", statuses: ["Needs more info"], guidance: "Staff need missing information before booking." },
  { label: "Booked", statuses: ["Booked"], guidance: "Appointment is scheduled and needs preparation." },
  { label: "Closed", statuses: ["Closed", "Not suitable"], guidance: "Journey step is closed or redirected." }
];

export function isInquiryStatus(value: unknown): value is InquiryStatus {
  return typeof value === "string" && inquiryStatusOptions.includes(value as InquiryStatus);
}
