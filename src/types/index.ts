export type InquiryStatus =
  | "New"
  | "Contacted"
  | "Booked"
  | "Needs more info"
  | "Not suitable"
  | "Closed";

export type InquiryEventType =
  | "inquiry_created"
  | "coordinator_called"
  | "insurance_requested"
  | "insurance_confirmed"
  | "appointment_offered"
  | "appointment_booked"
  | "patient_no_response"
  | "reminder_sent"
  | "follow_up_due"
  | "follow_up_completed"
  | "journey_started"
  | "journey_completed"
  | "missing_information_requested"
  | "status_changed"
  | "assignment_updated"
  | "note_added"
  | "continuity_signal_generated"
  | "language_support_confirmed"
  | "prep_checklist_completed"
  | "referral_sent"
  | "referral_loop_closed";

export type ContinuityActorType = "patient" | "caregiver" | "clinic_admin" | "ayati_operator" | "system";

export type InquiryAssignmentPriority = "routine" | "soon" | "urgent";

export type InquiryAssignmentState =
  | "new"
  | "contacting"
  | "awaiting_patient"
  | "awaiting_insurance"
  | "ready_to_book"
  | "booked"
  | "follow_up_due"
  | "completed"
  | "closed";

export type ContinuitySignalType =
  | "delayed_response"
  | "insurance_blocker"
  | "unclear_next_step"
  | "no_show_risk"
  | "follow_up_gap"
  | "caregiver_dependency"
  | "language_barrier";

export type ContinuitySignalSeverity = "low" | "medium" | "high";

export type ContinuityDecisionType =
  | "confidence_drop_risk"
  | "booking_hesitation"
  | "insurance_delay"
  | "no_response_risk"
  | "unclear_next_step"
  | "follow_up_gap"
  | "caregiver_dependency"
  | "language_support_needed"
  | "referral_loop_open"
  | "appointment_readiness";

export type InquiryEvent = {
  id: string;
  inquiryReference: string;
  eventType: InquiryEventType;
  eventLabel: string;
  eventNote?: string;
  actorType: ContinuityActorType;
  createdAt: string;
};

export type InquiryAssignment = {
  id: string;
  inquiryReference: string;
  assignedTo: string;
  priority: InquiryAssignmentPriority;
  dueAt?: string;
  currentState: InquiryAssignmentState;
  createdAt: string;
  updatedAt: string;
};

export type CoordinatorNote = {
  id: string;
  inquiryReference: string;
  note: string;
  authorName: string;
  createdAt: string;
};

export type ContinuitySignal = {
  id: string;
  inquiryReference: string;
  signalType: ContinuitySignalType;
  severity: ContinuitySignalSeverity;
  reason: string;
  recommendedNextAction: string;
  createdAt: string;
};

export type ContinuityDecision = {
  id: string;
  inquiryReference: string;
  decisionType: ContinuityDecisionType;
  confidenceScore: number;
  severity: ContinuitySignalSeverity;
  reason: string;
  recommendedNextAction: string;
  evidenceSummary: string;
  createdAt: string;
  updatedAt: string;
};

export type ContinuityDecisionSnapshot = {
  persisted: boolean;
  inquiryReference: string;
  confidenceScore: number;
  decisions: ContinuityDecision[];
  topDecision?: ContinuityDecision;
  recommendedNextAction: string;
  reason?: string;
};

export type CareActionType =
  | "referral"
  | "document"
  | "insurance"
  | "authorization"
  | "appointment"
  | "diagnostic"
  | "follow_up"
  | "medication_collection"
  | "administrative"
  | "other";

export type CareActionSourceType = "manual" | "csv_import" | "future_integration";

export type CareActionStatus =
  | "draft"
  | "active"
  | "waiting_on_patient"
  | "waiting_on_clinic"
  | "waiting_on_payer"
  | "waiting_on_caregiver"
  | "completed"
  | "cancelled"
  | "unknown";

export type CareActionResponsibleParty =
  | "patient"
  | "clinic"
  | "payer"
  | "caregiver"
  | "external_provider"
  | "unknown";

export type CareActionBlockerType =
  | "missing_referral"
  | "missing_document"
  | "approval_pending"
  | "patient_decision"
  | "clinic_response"
  | "payer_response"
  | "caregiver_action"
  | "scheduling"
  | "cost"
  | "other"
  | "unknown";

export type CareActionEventType =
  | "action_created"
  | "action_activated"
  | "patient_notified"
  | "patient_viewed"
  | "patient_acknowledged"
  | "document_requested"
  | "document_received"
  | "reminder_sent"
  | "staff_called_patient"
  | "owner_changed"
  | "status_changed"
  | "action_completed"
  | "action_cancelled"
  | "intervention_logged"
  | "outcome_verified";

export type CareActionActorType = "patient" | "caregiver" | "clinic_staff" | "ayati_admin" | "system";

export type CareActionInterventionType =
  | "call"
  | "whatsapp"
  | "sms"
  | "email"
  | "in_person"
  | "request_document"
  | "explain_requirement"
  | "other";

export type CareActionInterventionOutcome = "no_response" | "acknowledged" | "completed" | "still_pending" | "other";

export type CareActionOutcomeType = "completed" | "not_completed" | "completed_elsewhere" | "cancelled" | "unknown";

export type CareAction = {
  id: string;
  publicReference: string;
  organizationId: string;
  organizationSlug?: string;
  organizationName?: string;
  patientId?: string;
  inquiryId?: string;
  patientDisplayName: string;
  patientPhoneLast4?: string;
  title: string;
  patientInstruction: string;
  actionType: CareActionType;
  sourceType: CareActionSourceType;
  sourceSystem?: string;
  sourceReference?: string;
  status: CareActionStatus;
  responsibleParty: CareActionResponsibleParty;
  blockerType?: CareActionBlockerType;
  requiredBefore?: string;
  dueAt?: string;
  nothingRequiredFromPatient: boolean;
  completedAt?: string;
  cancelledAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type CareActionEvent = {
  id: string;
  careActionId: string;
  organizationId: string;
  eventType: CareActionEventType;
  actorType: CareActionActorType;
  actorId?: string;
  fromStatus?: CareActionStatus;
  toStatus?: CareActionStatus;
  metadata: Record<string, string | number | boolean | null>;
  createdAt: string;
};

export type CareActionIntervention = {
  id: string;
  careActionId: string;
  organizationId: string;
  interventionType: CareActionInterventionType;
  performedAt: string;
  notes?: string;
  outcome: CareActionInterventionOutcome;
  createdAt: string;
};

export type CareActionOutcome = {
  id: string;
  careActionId: string;
  organizationId: string;
  outcomeType: CareActionOutcomeType;
  verifiedAt?: string;
  timeToCompletionSeconds?: number;
  staffTouchCount?: number;
  createdAt: string;
};

export type CareActionQueueTab = "Needs Attention" | "Waiting" | "Completed";

export type CareActionQueueSnapshot = {
  enabled: boolean;
  persisted: boolean;
  organizationSlug?: string;
  actions: CareAction[];
  events: CareActionEvent[];
  interventions: CareActionIntervention[];
  outcomes: CareActionOutcome[];
  metrics?: CareActionPilotMetrics;
  reason?: string;
};

export type CareActionPilotMetrics = {
  total: number;
  active: number;
  completed: number;
  overdue: number;
  waitingOnPatient: number;
  waitingOnClinic: number;
  waitingOnPayer: number;
  completionRate: number;
  medianTimeToCompletionSeconds?: number;
  averageStaffInterventionsPerAction: number;
  topBlockers: Array<{ blockerType: string; count: number }>;
};

export type PatientCareActionSummary = {
  current?: CareAction;
  previousCompleted: CareAction[];
  events: CareActionEvent[];
  nextStepTitle: string;
  nextStepReason: string;
  primaryActionLabel?: string;
  waitingOn: string;
  nothingNeeded: boolean;
};

export type InquiryPatientMilestone =
  | "REQUEST_RECEIVED"
  | "CLINIC_REVIEWING"
  | "ACTION_REQUIRED"
  | "APPOINTMENT_OPTION_AVAILABLE"
  | "WAITING_FOR_PATIENT"
  | "BOOKED"
  | "COMPLETED";

export type InquiryClinicMilestone =
  | "NEW"
  | "ASSIGNED"
  | "REVIEWING"
  | "NEEDS_INFO"
  | "APPOINTMENT_OFFERED"
  | "WAITING_FOR_PATIENT"
  | "BOOKED"
  | "CLOSED";

export type CanonicalTimelineEvent = {
  id: string;
  inquiryId: string;
  reference: string;
  sourceTable: "inquiry_events" | "inquiry_status_events" | "synthetic";
  sourceRowId: string | null;
  occurredAt: string;
  eventType: string;
  actorType: "patient" | "clinic_staff" | "system";
  actorLabel: string | null;
  rawStatus: string | null;
  patientSafeStatus: InquiryPatientMilestone;
  clinicSafeStatus: InquiryClinicMilestone;
  title: string;
  description: string;
  patientTitle: string;
  patientDescription: string;
  isPatientVisible: boolean;
  dedupeKey: string;
  metadata: Record<string, unknown>;
};

export type CanonicalTimelineSnapshot = {
  persisted: boolean;
  inquiryReference: string;
  clinic: CanonicalTimelineEvent[];
  patient: CanonicalTimelineEvent[];
  currentPatientMilestone: InquiryPatientMilestone;
  currentClinicMilestone: InquiryClinicMilestone;
  reason?: string;
};

export type OperationalRiskSignal = {
  level: "low" | "medium" | "high";
  code: string;
  title: string;
  description: string;
  evidence: string[];
  patientVisible: false;
};

export type AssignmentDueStatus = {
  dueAt: string | null;
  source: "explicit" | "derived" | "none";
  status: "on_track" | "due_soon" | "overdue" | "none";
  relativeLabel: string;
};

export type OperationalDecisionRecommendation =
  | "review_inquiry"
  | "request_insurance"
  | "offer_appointment"
  | "send_reminder"
  | "mark_booked"
  | "complete_continuity_loop"
  | "no_action";

export type OperationalContinuityDecision = {
  recommendation: OperationalDecisionRecommendation;
  title: string;
  description: string;
  confidence: "low" | "medium" | "high";
  evidence: string[];
  requiresHumanReview: boolean;
};

export type OperationalDecisionSnapshot = OperationalContinuityDecision & {
  persisted: boolean;
  inquiryReference: string;
  reason?: string;
};

export type ContinuitySnapshot = {
  persisted: boolean;
  inquiryReference: string;
  events: InquiryEvent[];
  assignment?: InquiryAssignment;
  notes: CoordinatorNote[];
  signals: ContinuitySignal[];
  nextBestAction: string;
  reason?: string;
};

export type PatientJourneyTimelineItem = {
  id: string;
  label: string;
  description: string;
  createdAt: string;
  eventKey?:
    | "request_received"
    | "clinic_reviewed"
    | "more_information_needed"
    | "insurance_requested"
    | "appointment_offered"
    | "appointment_booked"
    | "reminder_sent"
    | "care_step_completed";
};

export type PatientJourneySignal =
  | "new"
  | "contacted"
  | "needs_more_info"
  | "insurance_requested"
  | "appointment_offered"
  | "reminder_sent"
  | "booked"
  | "closed"
  | "continuity_complete";

export type PatientJourneyMetaStage =
  | "request_received"
  | "clinic_reviewing"
  | "action_needed"
  | "booked"
  | "care_step_completed";

export type JourneyStatus =
  | "NOT_STARTED"
  | "RECEIVED"
  | "REVIEWING"
  | "ACTION_REQUIRED"
  | "BOOKED"
  | "VISIT_COMPLETED"
  | "FOLLOW_UP"
  | "CLOSED";

export type JourneyMilestoneState = "complete" | "current" | "upcoming";

export type PatientJourneyOwnership = "clinic" | "patient" | "none";

export type PatientJourneyLocale = "en" | "ar";

export type PatientJourneyDirection = "ltr" | "rtl";

export type PatientConfidenceRailStage = {
  id: JourneyStatus;
  label: string;
  state: JourneyMilestoneState;
  assistiveText: string;
};

export type FormattedPatientJourney = {
  journeyStatus: JourneyStatus;
  metaStage: PatientJourneyMetaStage;
  headline: string;
  ownership: PatientJourneyOwnership;
  ownershipLabel: string;
  ownershipDescription: string;
  currentMilestoneLabel: string;
  currentExplanation: string;
  nextAction: string;
  nextMilestoneLabel?: string;
  goalLabel: string;
  reassuranceCopy: string;
  patientSafeTimeline: PatientJourneyTimelineItem[];
  confidenceRailStages: PatientConfidenceRailStage[];
  direction: PatientJourneyDirection;
  locale: PatientJourneyLocale;
  lastUpdatedAt?: string;
  needsPatientAction: boolean;
  reliableExpectation?: string;
};

export type PatientJourneySnapshot = {
  persisted: boolean;
  reference: string;
  clinicName: string;
  patientName: string;
  mainConcern: string;
  currentStatus: string;
  nextBestPatientAction: string;
  reassuranceCopy: string;
  timeline: PatientJourneyTimelineItem[];
  careAction?: PatientCareActionSummary;
  confidence?: FormattedPatientJourney;
  preferredLanguage?: string;
  serviceInterest?: string;
  urgency?: "Routine" | "Soon" | "Urgent";
  reason?: string;
};

export type AdminRole = "clinic_admin" | "ayati_admin";

export type AuditActorRole = "patient" | "caregiver" | "clinic_admin" | "ayati_super_admin" | "system";

export type AuditSurface = "patient_app" | "caregiver_app" | "clinic_admin" | "ayati_super_admin" | "api";

export type AuditEntityType = "inquiry" | "clinic" | "clinic_profile" | "coordination_task" | "environment";

export type AuditLogEvent = {
  id: string;
  actorRole: AuditActorRole;
  action: string;
  entityType: AuditEntityType;
  entityId: string;
  surface: AuditSurface;
  clinicSlug?: string;
  metadata?: Record<string, string | number | boolean | null>;
  createdAt: string;
};

export type Service = {
  id: string;
  name: string;
  description: string;
  priceFrom?: number;
  priceTo?: number;
};

export type Doctor = {
  id: string;
  name: string;
  title: string;
  languages: string[];
  focusAreas: string[];
};

export type OperatingHour = {
  label: string;
  value: string;
};

export type ExperienceSignal = {
  label:
    | "Response speed"
    | "Language support"
    | "Follow-up support"
    | "Care clarity"
    | "Insurance guidance";
  value: "Strong" | "Good" | "Developing" | "Not yet set";
  note: string;
};

export type Clinic = {
  id: string;
  slug: string;
  name: string;
  status: "Approved" | "Pending review" | "Needs updates";
  bestForTag: string;
  profileControlled: boolean;
  imageAlt: string;
  description: string;
  emirate: string;
  area: string;
  address: string;
  specialties: string[];
  helpsWith: string[];
  services: Service[];
  doctors: Doctor[];
  languages: string[];
  insurance: string[];
  paymentNotes: string;
  priceRange: string;
  phone: string;
  whatsapp: string;
  email: string;
  website?: string;
  operatingHours: OperatingHour[];
  accessibilityNotes: string[];
  preparationNotes: string[];
  suitableFor: string[];
  claimsToVerify: string[];
  experienceSignals: ExperienceSignal[];
  missingInformation: string[];
  approvedAt?: string;
};

export type Inquiry = {
  id: string;
  clinicId?: string;
  clinicSlug: string;
  patientName: string;
  contact?: string;
  patientFor?: string;
  preferredLanguage: string;
  serviceInterest: string;
  urgency: "Routine" | "Soon" | "Urgent";
  status: InquiryStatus;
  responsibleParty?: "patient" | "caregiver" | "clinic" | "insurer" | "none";
  summary: string;
  insuranceProvider?: string;
  budgetPreference?: string;
  accessibilityNeeds?: string;
  hasReports?: boolean;
  reasonIfNotBooked?: string;
  timeToFirstResponseMinutes?: number;
  confusionReason?: string;
  createdAt: string;
};

export type PreVisitForm = {
  id: string;
  clinicId?: string;
  clinicSlug?: string;
  concern: string;
  duration: string;
  worry: string;
  hasReports: boolean;
  preferredLanguage: string;
  patientFor?: string;
  urgency?: Inquiry["urgency"];
  insuranceProvider?: string;
  budgetPreference?: string;
  accessibilityNeeds?: string;
  createdAt: string;
};

export type PreVisitSubmission = {
  reference: string;
  clinicId?: string;
  clinicSlug?: string;
  concern: string;
  duration: string;
  worry: string;
  hasReports: boolean;
  preferredLanguage: string;
  patientFor: string;
  urgency: Inquiry["urgency"];
  insuranceProvider: string;
  budgetPreference: string;
  accessibilityNeeds: string;
  name: string;
  contact: string;
  summary: string;
  createdAt: string;
};

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  clinicSlug?: string;
};
