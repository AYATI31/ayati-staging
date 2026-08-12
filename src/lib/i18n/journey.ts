import type { JourneyStatus, PatientJourneyLocale } from "@/types";

export const journeyDirections: Record<PatientJourneyLocale, "ltr" | "rtl"> = {
  ar: "rtl",
  en: "ltr"
};

export const journeyCopy = {
  ar: {
    statusLabels: {
      ACTION_REQUIRED: "مطلوب إجراء",
      BOOKED: "تم الحجز",
      CLOSED: "مغلقة",
      FOLLOW_UP: "المتابعة",
      NOT_STARTED: "لم تبدأ",
      RECEIVED: "تم الاستلام",
      REVIEWING: "قيد المراجعة",
      VISIT_COMPLETED: "اكتملت الزيارة"
    } satisfies Record<JourneyStatus, string>,
    stateLabels: {
      complete: "مكتملة",
      current: "المرحلة الحالية",
      upcoming: "قادمة"
    },
    timeline: {
      appointment_booked: {
        description: "تم تأكيد موعدك.",
        label: "تم تأكيد الموعد"
      },
      appointment_offered: {
        description: "أصبح خيار موعد متاحا.",
        label: "خيار موعد متاح"
      },
      care_step_completed: {
        description: "اكتملت خطوة الرعاية هذه.",
        label: "اكتملت خطوة الرعاية"
      },
      clinic_reviewed: {
        description: "راجعت العيادة طلبك.",
        label: "راجعت العيادة الطلب"
      },
      insurance_requested: {
        description: "تم طلب معلومات التأمين.",
        label: "معلومات التأمين مطلوبة"
      },
      more_information_needed: {
        description: "تم طلب معلومات إضافية للمتابعة.",
        label: "مطلوب مزيد من المعلومات"
      },
      reminder_sent: {
        description: "أرسلت العيادة تذكيرا أو متابعة.",
        label: "تم إرسال تذكير"
      },
      request_received: {
        description: (clinicName: string) => `استلمت ${clinicName} طلبك.`,
        label: "تم استلام الطلب"
      }
    },
    ui: {
      actionNeeded: "مطلوب إجراء منك",
      currentPosition: "الموقع الحالي",
      inquiryReference: "رقم طلب AYATI",
      journeyProgress: "تقدم الرحلة",
      lastUpdated: "آخر تحديث",
      noActionNeeded: "لا يوجد إجراء مطلوب الآن",
      nextExpectedMilestone: "المرحلة التالية المتوقعة",
      updates: "التحديثات",
      whereYouAreNow: "أين أنت الآن"
    }
  },
  en: {
    statusLabels: {
      ACTION_REQUIRED: "Action required",
      BOOKED: "Booked",
      CLOSED: "Closed",
      FOLLOW_UP: "Follow-up",
      NOT_STARTED: "Not started",
      RECEIVED: "Received",
      REVIEWING: "Reviewing",
      VISIT_COMPLETED: "Visit completed"
    } satisfies Record<JourneyStatus, string>,
    stateLabels: {
      complete: "Completed",
      current: "Current step",
      upcoming: "Upcoming"
    },
    timeline: {
      appointment_booked: {
        description: "Your appointment was confirmed.",
        label: "Appointment confirmed"
      },
      appointment_offered: {
        description: "An appointment option became available.",
        label: "Appointment option available"
      },
      care_step_completed: {
        description: "This care step was completed.",
        label: "Care step completed"
      },
      clinic_reviewed: {
        description: "The clinic reviewed your request.",
        label: "Clinic reviewed your request"
      },
      insurance_requested: {
        description: "Insurance information was requested.",
        label: "Insurance information requested"
      },
      more_information_needed: {
        description: "More information was requested to continue.",
        label: "More information needed"
      },
      reminder_sent: {
        description: "The clinic sent a reminder or follow-up.",
        label: "Reminder sent"
      },
      request_received: {
        description: (clinicName: string) => `${clinicName} received your request.`,
        label: "Request received"
      }
    },
    ui: {
      actionNeeded: "Action needed from you",
      currentPosition: "Current position",
      inquiryReference: "Inquiry reference",
      journeyProgress: "Journey progress",
      lastUpdated: "Last updated",
      noActionNeeded: "No action needed now",
      nextExpectedMilestone: "Next expected milestone",
      updates: "Updates",
      whereYouAreNow: "Where you are now"
    }
  }
} as const;

export function getJourneyDirection(locale: PatientJourneyLocale) {
  return journeyDirections[locale];
}
