import type {
  FormattedPatientJourney,
  JourneyStatus,
  PatientJourneyLocale,
  PatientJourneyMetaStage,
  PatientJourneyOwnership,
  PatientJourneySignal,
  PatientJourneyTimelineItem
} from "@/types";
import { getJourneyDirection, journeyCopy } from "@/lib/i18n/journey";
import {
  buildMilestoneDisplayStates,
  dedupePatientTimeline,
  deriveJourneyStatus,
  getLatestTimelineTimestamp,
  getNextMilestoneLabel,
  reverseForRtl
} from "@/lib/journey-state";

type StageCopy = {
  currentExplanation: string;
  goalLabel: string;
  headline: string;
  metaStage: PatientJourneyMetaStage;
  needsPatientAction: boolean;
  nextAction: string;
  ownership: PatientJourneyOwnership;
  ownershipDescription: string;
  ownershipLabel: string;
  reassuranceCopy: string;
};

const stageCopy: Record<PatientJourneyLocale, Record<PatientJourneySignal, StageCopy>> = {
  ar: {
    appointment_offered: {
      currentExplanation: "يوجد خيار موعد جاهز للتأكيد.",
      goalLabel: "الهدف: تأكيد موعد الزيارة",
      headline: "يوجد خيار موعد متاح.",
      metaStage: "action_needed",
      needsPatientAction: true,
      nextAction: "اختر أو أكد الموعد المناسب لك.",
      ownership: "patient",
      ownershipDescription: "تحتاج العيادة إلى ردك للمتابعة.",
      ownershipLabel: "في انتظارك",
      reassuranceCopy: "تم تحريك طلبك إلى الخطوة التالية. المطلوب الآن هو تأكيد الموعد المناسب."
    },
    booked: {
      currentExplanation: "تم تأكيد موعدك.",
      goalLabel: "تم الوصول للهدف: تم حجز الزيارة",
      headline: "تم تأكيد موعدك.",
      metaStage: "booked",
      needsPatientAction: false,
      nextAction: "راجع تعليمات التحضير قبل الزيارة.",
      ownership: "none",
      ownershipDescription: "لا يوجد إجراء مطلوب منك الآن.",
      ownershipLabel: "لا يوجد إجراء مطلوب منك الآن",
      reassuranceCopy: "تم حجز زيارتك. راجع ما يجب إحضاره واتبع تعليمات العيادة."
    },
    closed: {
      currentExplanation: "اكتملت خطوة الرعاية الحالية.",
      goalLabel: "اكتملت خطوة الرعاية",
      headline: "اكتملت خطوة الرعاية.",
      metaStage: "care_step_completed",
      needsPatientAction: false,
      nextAction: "اتبع التعليمات التالية من العيادة.",
      ownership: "none",
      ownershipDescription: "لا يوجد إجراء مطلوب منك الآن.",
      ownershipLabel: "لا يوجد إجراء مطلوب منك الآن",
      reassuranceCopy: "تم إغلاق هذه الخطوة في AYATI. استمر في اتباع تعليمات العيادة المباشرة."
    },
    contacted: {
      currentExplanation: "العيادة تراجع تفاصيل طلبك.",
      goalLabel: "الهدف: حجز زيارتك",
      headline: "العيادة تراجع طلبك.",
      metaStage: "clinic_reviewing",
      needsPatientAction: false,
      nextAction: "انتظر تحديث العيادة التالي.",
      ownership: "clinic",
      ownershipDescription: "العيادة تراجع التفاصيل قبل الخطوة التالية.",
      ownershipLabel: "في انتظار العيادة",
      reassuranceCopy: "تم تسجيل طلبك بوضوح والعيادة تعمل على الخطوة التالية."
    },
    continuity_complete: {
      currentExplanation: "اكتملت خطوة الرعاية الحالية.",
      goalLabel: "اكتملت خطوة الرعاية",
      headline: "اكتملت خطوة الرعاية.",
      metaStage: "care_step_completed",
      needsPatientAction: false,
      nextAction: "اتبع التعليمات التالية من العيادة.",
      ownership: "none",
      ownershipDescription: "لا يوجد إجراء مطلوب منك الآن.",
      ownershipLabel: "لا يوجد إجراء مطلوب منك الآن",
      reassuranceCopy: "تم إغلاق هذه الخطوة في AYATI. استمر في اتباع تعليمات العيادة المباشرة."
    },
    insurance_requested: {
      currentExplanation: "معلومات التأمين مطلوبة قبل الحجز.",
      goalLabel: "الهدف: إكمال معلومات الدفع أو التأمين",
      headline: "معلومات التأمين مطلوبة.",
      metaStage: "action_needed",
      needsPatientAction: true,
      nextAction: "شارك تفاصيل التأمين أو الدفع مع العيادة.",
      ownership: "patient",
      ownershipDescription: "تحتاج العيادة إلى معلومات منك للمتابعة.",
      ownershipLabel: "في انتظارك",
      reassuranceCopy: "تحتاج العيادة إلى توضيح التأمين أو الدفع قبل متابعة الحجز بثقة."
    },
    needs_more_info: {
      currentExplanation: "تحتاج العيادة إلى معلومات إضافية للمتابعة.",
      goalLabel: "الهدف: إكمال المعلومات المطلوبة",
      headline: "مطلوب مزيد من المعلومات.",
      metaStage: "action_needed",
      needsPatientAction: true,
      nextAction: "شارك المعلومات المطلوبة حتى تتمكن العيادة من المتابعة.",
      ownership: "patient",
      ownershipDescription: "تحتاج العيادة إلى معلومات منك للمتابعة.",
      ownershipLabel: "في انتظارك",
      reassuranceCopy: "تم تحديد خطوة واضحة. بمجرد مشاركة المعلومات، يمكن للعيادة المتابعة."
    },
    new: {
      currentExplanation: "العيادة تراجع تفاصيل طلبك.",
      goalLabel: "الهدف: حجز زيارتك",
      headline: "تم استلام طلبك.",
      metaStage: "request_received",
      needsPatientAction: false,
      nextAction: "ستراجع العيادة طلبك.",
      ownership: "clinic",
      ownershipDescription: "العيادة تراجع التفاصيل قبل الخطوة التالية.",
      ownershipLabel: "في انتظار العيادة",
      reassuranceCopy: "تم تسجيل طلبك بأمان. AYATI يساعد العيادة على رؤية التفاصيل المهمة بوضوح."
    },
    reminder_sent: {
      currentExplanation: "العيادة تنتظر ردك.",
      goalLabel: "الهدف: متابعة رحلة الرعاية",
      headline: "العيادة تنتظر ردك.",
      metaStage: "action_needed",
      needsPatientAction: true,
      nextAction: "رد على العيادة للمتابعة.",
      ownership: "patient",
      ownershipDescription: "تحتاج العيادة إلى ردك للمتابعة.",
      ownershipLabel: "في انتظارك",
      reassuranceCopy: "أرسلت العيادة تذكيرا أو متابعة. رد عندما تستطيع حتى تبقى الخطوة التالية واضحة."
    }
  },
  en: {
    appointment_offered: {
      currentExplanation: "An appointment option is ready for you to confirm.",
      goalLabel: "Goal: Confirm your visit",
      headline: "Appointment option available.",
      metaStage: "action_needed",
      needsPatientAction: true,
      nextAction: "Choose or confirm your appointment time.",
      ownership: "patient",
      ownershipDescription: "The clinic needs your response to continue.",
      ownershipLabel: "Waiting on: You",
      reassuranceCopy: "The clinic has moved your request forward. You only need to confirm the appointment option that works for you."
    },
    booked: {
      currentExplanation: "Your appointment is confirmed.",
      goalLabel: "Goal reached: Visit booked",
      headline: "Your appointment is confirmed.",
      metaStage: "booked",
      needsPatientAction: false,
      nextAction: "Review preparation instructions.",
      ownership: "none",
      ownershipDescription: "Nothing is needed from you right now.",
      ownershipLabel: "Nothing is needed from you right now",
      reassuranceCopy: "Your visit is booked. Check what to bring and follow any clinic instructions before you arrive."
    },
    closed: {
      currentExplanation: "This care step is complete.",
      goalLabel: "This care step is complete",
      headline: "This care step is complete.",
      metaStage: "care_step_completed",
      needsPatientAction: false,
      nextAction: "Follow the clinic's next instruction.",
      ownership: "none",
      ownershipDescription: "Nothing is needed from you right now.",
      ownershipLabel: "Nothing is needed from you right now",
      reassuranceCopy: "This AYATI journey step is closed. Keep following the clinic's direct instructions for any next steps."
    },
    contacted: {
      currentExplanation: "The clinic is reviewing your request.",
      goalLabel: "Goal: Book your visit",
      headline: "The clinic is reviewing your request.",
      metaStage: "clinic_reviewing",
      needsPatientAction: false,
      nextAction: "Wait for the clinic's next update.",
      ownership: "clinic",
      ownershipDescription: "The clinic is reviewing your details before the next step.",
      ownershipLabel: "Waiting on: Clinic",
      reassuranceCopy: "Your request is recorded clearly and the clinic is working through the next step."
    },
    continuity_complete: {
      currentExplanation: "This care step is complete.",
      goalLabel: "This care step is complete",
      headline: "This care step is complete.",
      metaStage: "care_step_completed",
      needsPatientAction: false,
      nextAction: "Follow the clinic's next instruction.",
      ownership: "none",
      ownershipDescription: "Nothing is needed from you right now.",
      ownershipLabel: "Nothing is needed from you right now",
      reassuranceCopy: "This AYATI journey step is closed. Keep following the clinic's direct instructions for any next steps."
    },
    insurance_requested: {
      currentExplanation: "Insurance information is needed before booking.",
      goalLabel: "Goal: Complete payment or insurance details",
      headline: "Insurance information needed.",
      metaStage: "action_needed",
      needsPatientAction: true,
      nextAction: "Share your insurance or payment details with the clinic.",
      ownership: "patient",
      ownershipDescription: "The clinic needs information from you to continue.",
      ownershipLabel: "Waiting on: You",
      reassuranceCopy: "The clinic needs payment or insurance clarity before it can confidently continue your booking path."
    },
    needs_more_info: {
      currentExplanation: "The clinic needs more information to continue.",
      goalLabel: "Goal: Complete the needed information",
      headline: "More information is needed.",
      metaStage: "action_needed",
      needsPatientAction: true,
      nextAction: "Share the requested information so the clinic can continue.",
      ownership: "patient",
      ownershipDescription: "The clinic needs information from you to continue.",
      ownershipLabel: "Waiting on: You",
      reassuranceCopy: "There is a clear next step. Once the information is shared, the clinic can continue."
    },
    new: {
      currentExplanation: "The clinic is reviewing your request.",
      goalLabel: "Goal: Book your visit",
      headline: "Your request has been received.",
      metaStage: "request_received",
      needsPatientAction: false,
      nextAction: "The clinic will review your request.",
      ownership: "clinic",
      ownershipDescription: "The clinic is reviewing your details before the next step.",
      ownershipLabel: "Waiting on: Clinic",
      reassuranceCopy: "Your request is safely recorded. AYATI is helping the clinic see the key details clearly."
    },
    reminder_sent: {
      currentExplanation: "The clinic is waiting for your response.",
      goalLabel: "Goal: Continue your care journey",
      headline: "Clinic is waiting for your response.",
      metaStage: "action_needed",
      needsPatientAction: true,
      nextAction: "Reply to continue your care journey.",
      ownership: "patient",
      ownershipDescription: "The clinic needs your response to continue.",
      ownershipLabel: "Waiting on: You",
      reassuranceCopy: "The clinic has sent a reminder or follow-up. Reply when you can so the next step stays clear."
    }
  }
};

export type PatientJourneyFormatInput = {
  clinicName: string;
  locale?: PatientJourneyLocale;
  reference: string;
  reliableExpectation?: string;
  signal: PatientJourneySignal;
  timeline: PatientJourneyTimelineItem[];
};

export function inferPatientJourneyLocale(language?: string | null): PatientJourneyLocale {
  const normalized = (language ?? "").trim().toLowerCase();
  return normalized === "ar" || normalized.includes("arabic") || normalized.includes("العربية") ? "ar" : "en";
}

function inferEventKey(item: PatientJourneyTimelineItem): NonNullable<PatientJourneyTimelineItem["eventKey"]> {
  if (item.eventKey) {
    return item.eventKey;
  }

  const text = `${item.label} ${item.description}`.toLowerCase();

  if (text.includes("appointment option") || text.includes("offered")) return "appointment_offered";
  if (text.includes("insurance")) return "insurance_requested";
  if (text.includes("reminder")) return "reminder_sent";
  if (text.includes("booked") || text.includes("confirmed")) return "appointment_booked";
  if (text.includes("closed") || text.includes("completed")) return "care_step_completed";
  if (text.includes("needs more info") || text.includes("more information")) return "more_information_needed";
  if (text.includes("contacted") || text.includes("reviewed")) return "clinic_reviewed";

  return "request_received";
}

function humanizeTimeline({
  clinicName,
  locale,
  timeline
}: {
  clinicName: string;
  locale: PatientJourneyLocale;
  timeline: PatientJourneyTimelineItem[];
}) {
  const copy = journeyCopy[locale].timeline;

  const humanized = dedupePatientTimeline(timeline).map((item) => {
    const eventKey = inferEventKey(item);
    const eventCopy = copy[eventKey];
    const description = typeof eventCopy.description === "function" ? eventCopy.description(clinicName) : eventCopy.description;

    return {
      createdAt: item.createdAt,
      description,
      eventKey,
      id: `${item.id}-${eventKey}`,
      label: eventCopy.label
    };
  });

  return dedupePatientTimeline(humanized);
}

function metaStageFromJourneyStatus(status: JourneyStatus): PatientJourneyMetaStage {
  if (status === "ACTION_REQUIRED") return "action_needed";
  if (status === "BOOKED") return "booked";
  if (status === "VISIT_COMPLETED" || status === "FOLLOW_UP" || status === "CLOSED") return "care_step_completed";
  if (status === "RECEIVED") return "request_received";
  return "clinic_reviewing";
}

export function formatPatientJourney({
  clinicName,
  locale = "en",
  reliableExpectation,
  signal,
  timeline
}: PatientJourneyFormatInput): FormattedPatientJourney {
  const copy = stageCopy[locale][signal];
  const patientSafeTimeline = humanizeTimeline({
    clinicName,
    locale,
    timeline
  });
  const journeyStatus = deriveJourneyStatus(signal);
  const stages = buildMilestoneDisplayStates({
    locale,
    status: journeyStatus,
    timeline: patientSafeTimeline
  });
  const confidenceRailStages = reverseForRtl(stages, locale);
  const currentMilestoneLabel = journeyCopy[locale].statusLabels[journeyStatus];
  const nextMilestoneLabel = getNextMilestoneLabel({
    locale,
    status: journeyStatus,
    timeline: patientSafeTimeline
  });

  return {
    confidenceRailStages,
    currentExplanation: copy.currentExplanation,
    currentMilestoneLabel,
    direction: getJourneyDirection(locale),
    goalLabel: copy.goalLabel,
    headline: copy.headline,
    journeyStatus,
    lastUpdatedAt: getLatestTimelineTimestamp(patientSafeTimeline),
    locale,
    metaStage: copy.metaStage ?? metaStageFromJourneyStatus(journeyStatus),
    needsPatientAction: copy.needsPatientAction,
    nextAction: copy.nextAction,
    nextMilestoneLabel,
    ownership: copy.ownership,
    ownershipDescription: copy.ownershipDescription,
    ownershipLabel: copy.ownershipLabel,
    patientSafeTimeline,
    reassuranceCopy: copy.reassuranceCopy,
    reliableExpectation
  };
}
