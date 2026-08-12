import "server-only";

import type { CreateCareActionInput } from "@/lib/supabase/care-actions";

export type CareActionSourceAdapterName =
  | "manual"
  | "csv_import"
  | "medas"
  | "axora"
  | "nabidh"
  | "malaffi"
  | "riayati";

export type CareActionSourceAdapter = {
  name: CareActionSourceAdapterName;
  available: boolean;
  normalize(input: CreateCareActionInput): CreateCareActionInput;
};

export const manualCareActionAdapter: CareActionSourceAdapter = {
  available: true,
  name: "manual",
  normalize(input) {
    return {
      ...input,
      sourceReference: input.sourceReference ?? input.inquiryReference
    };
  }
};

export const unavailableCareActionAdapters: CareActionSourceAdapter[] = ([
  "csv_import",
  "medas",
  "axora",
  "nabidh",
  "malaffi",
  "riayati"
] satisfies CareActionSourceAdapterName[]).map((name) => ({
  available: false,
  name,
  normalize(input) {
    return input;
  }
}));
