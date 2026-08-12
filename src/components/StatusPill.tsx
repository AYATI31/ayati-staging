import { clsx } from "clsx";
import { inquiryStatusTone } from "@/lib/inquiry-status";
import type { InquiryStatus } from "@/types";

export function StatusPill({ status }: { status: InquiryStatus }) {
  return <span className={clsx("rounded-md px-2.5 py-1 text-xs font-semibold", inquiryStatusTone[status])}>{status}</span>;
}
