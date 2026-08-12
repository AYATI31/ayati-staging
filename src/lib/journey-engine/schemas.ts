import { z } from "zod";
import { journeyEventTypes } from "@/lib/journey-engine/types";

const trimmedText = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => z.string().trim().max(max).optional();

export const inquiryCreationSchema = z.object({
  accessibilityNeeds: optionalText(240),
  budgetPreference: optionalText(120),
  clinicId: z.string().uuid().optional(),
  clinicSlug: trimmedText(100),
  concern: trimmedText(240),
  contact: z.string().trim().regex(/^\+?[0-9 ()-]{8,22}$/),
  createdAt: z.string().datetime().optional(),
  duration: optionalText(120),
  hasReports: z.boolean().default(false),
  insuranceProvider: optionalText(160),
  name: trimmedText(120),
  patientFor: optionalText(80),
  preferredLanguage: trimmedText(80).default("English"),
  preferredLanguageCode: z.string().trim().max(12).optional(),
  reference: z.string().trim().regex(/^AYATI-[A-Z0-9-]{6,48}$/i).optional(),
  summary: trimmedText(600),
  urgency: z.enum(["Routine", "Soon", "Urgent"]).default("Routine"),
  worry: optionalText(240)
});

export const journeyTransitionSchema = z.object({
  eventType: z.enum(journeyEventTypes),
  idempotencyKey: z.string().trim().min(8).max(120),
  metadata: z.object({
    startsAt: z.string().datetime({ offset: true }).optional(),
    timezone: z.string().trim().max(64).optional(),
    dueAt: z.string().datetime({ offset: true }).optional(),
    patientCopy: optionalText(240),
    patientCopyAr: optionalText(240),
    responsibleParty: z.enum(["patient", "caregiver"]).optional(),
    requirementId: z.string().uuid().optional(),
    requirementType: z.enum(["insurance", "identity", "referral", "report", "availability", "approval", "other"]).optional(),
    requirementLabel: optionalText(120),
    requirementSource: optionalText(120),
    verificationStatus: z.enum(["unverified", "facility_confirmed", "payer_confirmed", "system_confirmed"]).optional()
  }).default({})
}).superRefine((value, context) => {
  if (value.eventType === "INFORMATION_REQUESTED" && !value.metadata.requirementLabel) {
    context.addIssue({ code: "custom", message: "Specify the information required.", path: ["metadata", "requirementLabel"] });
  }
});

export type InquiryCreationInput = z.infer<typeof inquiryCreationSchema>;
export type JourneyTransitionInput = z.infer<typeof journeyTransitionSchema>;
