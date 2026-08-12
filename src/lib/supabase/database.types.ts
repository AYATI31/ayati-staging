export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      audit_log_events: {
        Row: {
          id: string;
          actor_role: Database["public"]["Enums"]["audit_actor_role"];
          actor_user_id: string | null;
          action: string;
          entity_type: Database["public"]["Enums"]["audit_entity_type"];
          entity_id: string;
          surface: Database["public"]["Enums"]["audit_surface"];
          clinic_id: string | null;
          patient_id: string | null;
          actor_admin_user_id: string | null;
          request_id: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_role: Database["public"]["Enums"]["audit_actor_role"];
          actor_user_id?: string | null;
          action: string;
          entity_type: Database["public"]["Enums"]["audit_entity_type"];
          entity_id: string;
          surface: Database["public"]["Enums"]["audit_surface"];
          clinic_id?: string | null;
          patient_id?: string | null;
          actor_admin_user_id?: string | null;
          request_id?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["audit_log_events"]["Insert"]>;
        Relationships: [];
      };
      clinics: {
        Row: {
          id: string;
          slug: string;
          name: string;
          status: Database["public"]["Enums"]["clinic_status"];
          profile_controlled: boolean;
          best_for_tag: string | null;
          image_url: string | null;
          image_alt: string | null;
          description: string;
          emirate: string;
          area: string;
          address: string | null;
          phone: string | null;
          whatsapp: string | null;
          email: string | null;
          website: string | null;
          helps_with: string[];
          payment_notes: string | null;
          price_range: string | null;
          accessibility_notes: string[];
          preparation_notes: string[];
          suitable_for: string[];
          claims_to_verify: string[];
          missing_information: string[];
          approved_at: string | null;
          is_demo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          name: string;
          status?: Database["public"]["Enums"]["clinic_status"];
          profile_controlled?: boolean;
          best_for_tag?: string | null;
          image_url?: string | null;
          image_alt?: string | null;
          description: string;
          emirate: string;
          area: string;
          address?: string | null;
          phone?: string | null;
          whatsapp?: string | null;
          email?: string | null;
          website?: string | null;
          helps_with?: string[];
          payment_notes?: string | null;
          price_range?: string | null;
          accessibility_notes?: string[];
          preparation_notes?: string[];
          suitable_for?: string[];
          claims_to_verify?: string[];
          missing_information?: string[];
          approved_at?: string | null;
          is_demo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["clinics"]["Insert"]>;
        Relationships: [];
      };
      languages: {
        Row: {
          id: string;
          code: string | null;
          name: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          code?: string | null;
          name: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["languages"]["Insert"]>;
        Relationships: [];
      };
      insurance_providers: {
        Row: {
          id: string;
          name: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["insurance_providers"]["Insert"]>;
        Relationships: [];
      };
      clinic_memberships: {
        Row: {
          id: string;
          clinic_id: string;
          user_id: string;
          role: "clinic_admin" | "staff" | "doctor" | "agent";
          created_at: string;
        };
        Insert: {
          id?: string;
          clinic_id: string;
          user_id: string;
          role: "clinic_admin" | "staff" | "doctor" | "agent";
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["clinic_memberships"]["Insert"]>;
        Relationships: [];
      };
      admin_users: {
        Row: {
          id: string;
          auth_user_id: string | null;
          name: string;
          email: string;
          role: Database["public"]["Enums"]["admin_role"];
          clinic_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          auth_user_id?: string | null;
          name: string;
          email: string;
          role: Database["public"]["Enums"]["admin_role"];
          clinic_id?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["admin_users"]["Insert"]>;
        Relationships: [];
      };
      patients: {
        Row: {
          id: string;
          auth_user_id: string | null;
          full_name: string;
          phone_e164: string | null;
          email: string | null;
          date_of_birth: string | null;
          sex: "female" | "male" | "other" | "unknown" | null;
          nationality: string | null;
          city: string | null;
          preferred_language_code: string | null;
          is_demo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          auth_user_id?: string | null;
          full_name: string;
          phone_e164?: string | null;
          email?: string | null;
          date_of_birth?: string | null;
          sex?: "female" | "male" | "other" | "unknown" | null;
          nationality?: string | null;
          city?: string | null;
          preferred_language_code?: string | null;
          is_demo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["patients"]["Insert"]>;
        Relationships: [];
      };
      caregiver_consents: {
        Row: {
          id: string;
          patient_id: string;
          caregiver_user_id: string;
          granted_by_user_id: string | null;
          relationship: string;
          status: "pending" | "active" | "declined" | "revoked" | "expired";
          permission_scope: Json;
          requested_at: string;
          decided_at: string | null;
          expires_at: string | null;
          revoked_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          patient_id: string;
          caregiver_user_id: string;
          granted_by_user_id?: string | null;
          relationship: string;
          status?: "pending" | "active" | "declined" | "revoked" | "expired";
          permission_scope?: Json;
          requested_at?: string;
          decided_at?: string | null;
          expires_at?: string | null;
          revoked_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["caregiver_consents"]["Insert"]>;
        Relationships: [];
      };
      caregiver_links: {
        Row: {
          id: string;
          caregiver_user_id: string;
          dependent_patient_id: string;
          consent_id: string | null;
          relationship: string;
          permission_scope: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          caregiver_user_id: string;
          dependent_patient_id: string;
          consent_id?: string | null;
          relationship: string;
          permission_scope?: Json;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["caregiver_links"]["Insert"]>;
        Relationships: [];
      };
      journeys: {
        Row: {
          id: string;
          public_reference: string | null;
          patient_id: string;
          clinic_id: string | null;
          inquiry_id: string | null;
          journey_type: string;
          source_channel: string;
          status: string;
          current_step_id: string | null;
          current_stage: "received" | "reviewing" | "appointment_offered" | "appointment_confirmed" | "care_completed";
          responsible_party: "patient" | "caregiver" | "clinic" | "insurer" | "none";
          blocking_reason: string | null;
          action_status: "pending" | "blocked" | "ready" | "completed" | "cancelled";
          current_action_id: string | null;
          urgency: string | null;
          no_show_risk_score: number | null;
          adherence_risk_score: number | null;
          next_best_action: Json;
          care_context: Json;
          is_demo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          public_reference?: string | null;
          patient_id: string;
          clinic_id?: string | null;
          inquiry_id?: string | null;
          journey_type?: string;
          source_channel?: string;
          status?: string;
          current_step_id?: string | null;
          current_stage?: "received" | "reviewing" | "appointment_offered" | "appointment_confirmed" | "care_completed";
          responsible_party?: "patient" | "caregiver" | "clinic" | "insurer" | "none";
          blocking_reason?: string | null;
          action_status?: "pending" | "blocked" | "ready" | "completed" | "cancelled";
          current_action_id?: string | null;
          urgency?: string | null;
          no_show_risk_score?: number | null;
          adherence_risk_score?: number | null;
          next_best_action?: Json;
          care_context?: Json;
          is_demo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["journeys"]["Insert"]>;
        Relationships: [];
      };
      journey_events: {
        Row: {
          id: string;
          journey_id: string;
          event_type: string;
          event_key: string | null;
          actor_type: "patient" | "caregiver" | "clinic_staff" | "ayati_admin" | "system";
          actor_id: string | null;
          previous_stage: string | null;
          new_stage: string | null;
          patient_visible: boolean;
          patient_copy_en: string | null;
          patient_copy_ar: string | null;
          idempotency_key: string | null;
          payload: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          journey_id: string;
          event_type: string;
          event_key?: string | null;
          actor_type: "patient" | "caregiver" | "clinic_staff" | "ayati_admin" | "system";
          actor_id?: string | null;
          previous_stage?: string | null;
          new_stage?: string | null;
          patient_visible?: boolean;
          patient_copy_en?: string | null;
          patient_copy_ar?: string | null;
          idempotency_key?: string | null;
          payload?: Json;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["journey_events"]["Insert"]>;
        Relationships: [];
      };
      appointments: {
        Row: {
          id: string;
          public_reference: string;
          journey_id: string;
          inquiry_id: string | null;
          clinic_id: string;
          status: "offered" | "confirmed" | "superseded" | "cancelled" | "completed";
          starts_at: string | null;
          timezone: string;
          patient_copy_en: string | null;
          patient_copy_ar: string | null;
          offered_by: string | null;
          confirmed_by: string | null;
          confirmed_at: string | null;
          is_demo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          public_reference?: string;
          journey_id: string;
          inquiry_id?: string | null;
          clinic_id: string;
          status?: "offered" | "confirmed" | "superseded" | "cancelled" | "completed";
          starts_at?: string | null;
          timezone?: string;
          patient_copy_en?: string | null;
          patient_copy_ar?: string | null;
          offered_by?: string | null;
          confirmed_by?: string | null;
          confirmed_at?: string | null;
          is_demo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["appointments"]["Insert"]>;
        Relationships: [];
      };
      access_requirements: {
        Row: {
          id: string;
          payer_id: string | null;
          network_name: string | null;
          facility_id: string;
          service_id: string | null;
          requirement_type: "insurance" | "identity" | "referral" | "report" | "availability" | "approval" | "other";
          requirement_label: string;
          requirement_source: string;
          verification_status: "unverified" | "facility_confirmed" | "payer_confirmed" | "system_confirmed";
          effective_date: string | null;
          notes: string | null;
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          payer_id?: string | null;
          network_name?: string | null;
          facility_id: string;
          service_id?: string | null;
          requirement_type: "insurance" | "identity" | "referral" | "report" | "availability" | "approval" | "other";
          requirement_label: string;
          requirement_source: string;
          verification_status?: "unverified" | "facility_confirmed" | "payer_confirmed" | "system_confirmed";
          effective_date?: string | null;
          notes?: string | null;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["access_requirements"]["Insert"]>;
        Relationships: [];
      };
      journey_requirements: {
        Row: {
          id: string;
          journey_id: string;
          access_requirement_id: string | null;
          requirement_type: "insurance" | "identity" | "referral" | "report" | "availability" | "approval" | "other";
          requirement_label: string;
          requirement_source: string;
          verification_status: "unverified" | "facility_confirmed" | "payer_confirmed" | "system_confirmed";
          status: "outstanding" | "acknowledged" | "received" | "cleared" | "cancelled";
          responsible_party: "patient" | "caregiver" | "clinic" | "insurer";
          patient_copy_en: string;
          patient_copy_ar: string | null;
          resolved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          journey_id: string;
          access_requirement_id?: string | null;
          requirement_type: "insurance" | "identity" | "referral" | "report" | "availability" | "approval" | "other";
          requirement_label: string;
          requirement_source: string;
          verification_status?: "unverified" | "facility_confirmed" | "payer_confirmed" | "system_confirmed";
          status?: "outstanding" | "acknowledged" | "received" | "cleared" | "cancelled";
          responsible_party?: "patient" | "caregiver" | "clinic" | "insurer";
          patient_copy_en: string;
          patient_copy_ar?: string | null;
          resolved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["journey_requirements"]["Insert"]>;
        Relationships: [];
      };
      pilot_product_events: {
        Row: {
          id: string;
          event_name: string;
          surface: "patient" | "caregiver" | "clinic" | "admin";
          session_id_hash: string;
          journey_id: string | null;
          inquiry_reference: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          event_name: string;
          surface: "patient" | "caregiver" | "clinic" | "admin";
          session_id_hash: string;
          journey_id?: string | null;
          inquiry_reference?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["pilot_product_events"]["Insert"]>;
        Relationships: [];
      };
      inquiries: {
        Row: {
          id: string;
          public_reference: string;
          clinic_id: string | null;
          clinic_slug: string | null;
          patient_id: string | null;
          patient_name: string;
          contact_value: string;
          patient_for: string | null;
          preferred_language_id: string | null;
          preferred_language_code: string | null;
          preferred_language_text: string;
          service_interest: string;
          urgency: Database["public"]["Enums"]["urgency_level"];
          status: Database["public"]["Enums"]["inquiry_status"];
          booking_status: string;
          summary: string;
          intent: string | null;
          symptom_text: string | null;
          insurance_provider_id: string | null;
          insurance_provider_text: string | null;
          budget_preference: string | null;
          accessibility_needs: string | null;
          has_reports: boolean | null;
          reason_if_not_booked: string | null;
          time_to_first_response_minutes: number | null;
          confusion_reason: string | null;
          source_channel: string;
          ai_summary: Json;
          next_best_action: Json;
          is_demo: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          public_reference: string;
          clinic_id?: string | null;
          clinic_slug?: string | null;
          patient_id?: string | null;
          patient_name: string;
          contact_value: string;
          patient_for?: string | null;
          preferred_language_id?: string | null;
          preferred_language_code?: string | null;
          preferred_language_text?: string;
          service_interest: string;
          urgency?: Database["public"]["Enums"]["urgency_level"];
          status?: Database["public"]["Enums"]["inquiry_status"];
          booking_status?: string;
          summary: string;
          intent?: string | null;
          symptom_text?: string | null;
          insurance_provider_id?: string | null;
          insurance_provider_text?: string | null;
          budget_preference?: string | null;
          accessibility_needs?: string | null;
          has_reports?: boolean | null;
          reason_if_not_booked?: string | null;
          time_to_first_response_minutes?: number | null;
          confusion_reason?: string | null;
          source_channel?: string;
          ai_summary?: Json;
          next_best_action?: Json;
          is_demo?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["inquiries"]["Insert"]>;
        Relationships: [];
      };
      pre_visit_forms: {
        Row: {
          id: string;
          inquiry_id: string | null;
          clinic_id: string | null;
          clinic_slug: string | null;
          concern: string;
          duration: string;
          worry: string | null;
          has_reports: boolean;
          preferred_language_id: string | null;
          preferred_language_text: string;
          patient_for: string | null;
          urgency: Database["public"]["Enums"]["urgency_level"] | null;
          insurance_provider_text: string | null;
          budget_preference: string | null;
          accessibility_needs: string | null;
          summary: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          inquiry_id?: string | null;
          clinic_id?: string | null;
          clinic_slug?: string | null;
          concern: string;
          duration: string;
          worry?: string | null;
          has_reports?: boolean;
          preferred_language_id?: string | null;
          preferred_language_text?: string;
          patient_for?: string | null;
          urgency?: Database["public"]["Enums"]["urgency_level"] | null;
          insurance_provider_text?: string | null;
          budget_preference?: string | null;
          accessibility_needs?: string | null;
          summary: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["pre_visit_forms"]["Insert"]>;
        Relationships: [];
      };
      inquiry_status_events: {
        Row: {
          id: string;
          inquiry_id: string;
          status: Database["public"]["Enums"]["inquiry_status"];
          note: string | null;
          patient_visible: boolean;
          patient_copy_en: string | null;
          patient_copy_ar: string | null;
          actor_type: "patient" | "caregiver" | "clinic_staff" | "ayati_admin" | "system" | null;
          actor_user_id: string | null;
          actor_admin_user_id: string | null;
          source: string;
          idempotency_key: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          inquiry_id: string;
          status: Database["public"]["Enums"]["inquiry_status"];
          note?: string | null;
          patient_visible?: boolean;
          patient_copy_en?: string | null;
          patient_copy_ar?: string | null;
          actor_type?: "patient" | "caregiver" | "clinic_staff" | "ayati_admin" | "system" | null;
          actor_user_id?: string | null;
          actor_admin_user_id?: string | null;
          source?: string;
          idempotency_key?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["inquiry_status_events"]["Insert"]>;
        Relationships: [];
      };
      inquiry_events: {
        Row: {
          id: string;
          inquiry_reference: string;
          event_type: Database["public"]["Enums"]["inquiry_event_type"];
          event_label: string;
          event_note: string | null;
          actor_type: Database["public"]["Enums"]["continuity_actor_type"];
          created_at: string;
        };
        Insert: {
          id?: string;
          inquiry_reference: string;
          event_type: Database["public"]["Enums"]["inquiry_event_type"];
          event_label: string;
          event_note?: string | null;
          actor_type?: Database["public"]["Enums"]["continuity_actor_type"];
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["inquiry_events"]["Insert"]>;
        Relationships: [];
      };
      inquiry_assignments: {
        Row: {
          id: string;
          inquiry_reference: string;
          assigned_to: string;
          priority: Database["public"]["Enums"]["assignment_priority"];
          due_at: string | null;
          current_state: Database["public"]["Enums"]["assignment_state"];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          inquiry_reference: string;
          assigned_to: string;
          priority?: Database["public"]["Enums"]["assignment_priority"];
          due_at?: string | null;
          current_state?: Database["public"]["Enums"]["assignment_state"];
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["inquiry_assignments"]["Insert"]>;
        Relationships: [];
      };
      coordinator_notes: {
        Row: {
          id: string;
          inquiry_reference: string;
          note: string;
          author_name: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          inquiry_reference: string;
          note: string;
          author_name: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["coordinator_notes"]["Insert"]>;
        Relationships: [];
      };
      continuity_signals: {
        Row: {
          id: string;
          inquiry_reference: string;
          signal_type: Database["public"]["Enums"]["continuity_signal_type"];
          severity: Database["public"]["Enums"]["continuity_signal_severity"];
          reason: string;
          recommended_next_action: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          inquiry_reference: string;
          signal_type: Database["public"]["Enums"]["continuity_signal_type"];
          severity: Database["public"]["Enums"]["continuity_signal_severity"];
          reason: string;
          recommended_next_action: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["continuity_signals"]["Insert"]>;
        Relationships: [];
      };
      continuity_decisions: {
        Row: {
          id: string;
          inquiry_reference: string;
          decision_type: Database["public"]["Enums"]["continuity_decision_type"];
          confidence_score: number;
          severity: Database["public"]["Enums"]["continuity_signal_severity"];
          reason: string;
          recommended_next_action: string;
          evidence_summary: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          inquiry_reference: string;
          decision_type: Database["public"]["Enums"]["continuity_decision_type"];
          confidence_score?: number;
          severity: Database["public"]["Enums"]["continuity_signal_severity"];
          reason: string;
          recommended_next_action: string;
          evidence_summary: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["continuity_decisions"]["Insert"]>;
        Relationships: [];
      };
      care_action_pilot_organizations: {
        Row: {
          id: string;
          organization_id: string;
          enabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["care_action_pilot_organizations"]["Insert"]>;
        Relationships: [];
      };
      care_actions: {
        Row: {
          id: string;
          public_reference: string;
          organization_id: string;
          patient_id: string | null;
          inquiry_id: string | null;
          patient_display_name: string;
          patient_phone_last4: string | null;
          title: string;
          patient_instruction: string;
          action_type:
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
          source_type: "manual" | "csv_import" | "future_integration";
          source_system: string | null;
          source_reference: string | null;
          status:
            | "draft"
            | "active"
            | "waiting_on_patient"
            | "waiting_on_clinic"
            | "waiting_on_payer"
            | "waiting_on_caregiver"
            | "completed"
            | "cancelled"
            | "unknown";
          responsible_party: "patient" | "clinic" | "payer" | "caregiver" | "external_provider" | "unknown";
          blocker_type:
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
            | "unknown"
            | null;
          required_before: string | null;
          due_at: string | null;
          nothing_required_from_patient: boolean;
          completed_at: string | null;
          cancelled_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          public_reference?: string;
          organization_id: string;
          patient_id?: string | null;
          inquiry_id?: string | null;
          patient_display_name: string;
          patient_phone_last4?: string | null;
          title: string;
          patient_instruction: string;
          action_type:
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
          source_type?: "manual" | "csv_import" | "future_integration";
          source_system?: string | null;
          source_reference?: string | null;
          status?:
            | "draft"
            | "active"
            | "waiting_on_patient"
            | "waiting_on_clinic"
            | "waiting_on_payer"
            | "waiting_on_caregiver"
            | "completed"
            | "cancelled"
            | "unknown";
          responsible_party?: "patient" | "clinic" | "payer" | "caregiver" | "external_provider" | "unknown";
          blocker_type?:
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
            | "unknown"
            | null;
          required_before?: string | null;
          due_at?: string | null;
          nothing_required_from_patient?: boolean;
          completed_at?: string | null;
          cancelled_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["care_actions"]["Insert"]>;
        Relationships: [];
      };
      care_action_events: {
        Row: {
          id: string;
          care_action_id: string;
          organization_id: string;
          event_type:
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
          actor_type: "patient" | "caregiver" | "clinic_staff" | "ayati_admin" | "system";
          actor_id: string | null;
          from_status: string | null;
          to_status: string | null;
          patient_visible: boolean;
          patient_copy_en: string | null;
          patient_copy_ar: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          care_action_id: string;
          organization_id: string;
          event_type:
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
          actor_type: "patient" | "caregiver" | "clinic_staff" | "ayati_admin" | "system";
          actor_id?: string | null;
          from_status?: string | null;
          to_status?: string | null;
          patient_visible?: boolean;
          patient_copy_en?: string | null;
          patient_copy_ar?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["care_action_events"]["Insert"]>;
        Relationships: [];
      };
      care_action_interventions: {
        Row: {
          id: string;
          care_action_id: string;
          organization_id: string;
          intervention_type: "call" | "whatsapp" | "sms" | "email" | "in_person" | "request_document" | "explain_requirement" | "other";
          performed_by: string | null;
          performed_at: string;
          notes: string | null;
          outcome: "no_response" | "acknowledged" | "completed" | "still_pending" | "other";
          created_at: string;
        };
        Insert: {
          id?: string;
          care_action_id: string;
          organization_id: string;
          intervention_type: "call" | "whatsapp" | "sms" | "email" | "in_person" | "request_document" | "explain_requirement" | "other";
          performed_by?: string | null;
          performed_at?: string;
          notes?: string | null;
          outcome?: "no_response" | "acknowledged" | "completed" | "still_pending" | "other";
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["care_action_interventions"]["Insert"]>;
        Relationships: [];
      };
      care_action_outcomes: {
        Row: {
          id: string;
          care_action_id: string;
          organization_id: string;
          outcome_type: "completed" | "not_completed" | "completed_elsewhere" | "cancelled" | "unknown";
          verified_by: string | null;
          verified_at: string | null;
          time_to_completion_seconds: number | null;
          staff_touch_count: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          care_action_id: string;
          organization_id: string;
          outcome_type: "completed" | "not_completed" | "completed_elsewhere" | "cancelled" | "unknown";
          verified_by?: string | null;
          verified_at?: string | null;
          time_to_completion_seconds?: number | null;
          staff_touch_count?: number | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["care_action_outcomes"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      ayati_caregiver_has_permission: {
        Args: { target_patient_id: string; required_permission: string };
        Returns: boolean;
      };
      consume_api_rate_limit: {
        Args: { p_scope: string; p_identifier_hash: string; p_limit: number; p_window_seconds: number };
        Returns: boolean;
      };
      create_ayati_pilot_inquiry: {
        Args: { p_payload: Json; p_idempotency_key?: string | null };
        Returns: Json;
      };
      reset_ayati_demo_environment: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      transition_ayati_journey: {
        Args: {
          p_reference: string;
          p_event_type: string;
          p_actor_type: string;
          p_actor_id?: string | null;
          p_metadata?: Json;
          p_idempotency_key?: string | null;
        };
        Returns: Json;
      };
    };
    Enums: {
      admin_role: "clinic_admin" | "ayati_admin";
      assignment_priority: "routine" | "soon" | "urgent";
      assignment_state:
        | "new"
        | "contacting"
        | "awaiting_patient"
        | "awaiting_insurance"
        | "ready_to_book"
        | "booked"
        | "follow_up_due"
        | "completed"
        | "closed";
      audit_actor_role: "patient" | "caregiver" | "clinic_admin" | "clinic_staff" | "ayati_super_admin" | "system";
      audit_entity_type:
        | "inquiry"
        | "inquiry_status"
        | "clinic"
        | "clinic_profile"
        | "clinic_membership"
        | "patient"
        | "caregiver_consent"
        | "care_action"
        | "coordination_task"
        | "environment";
      audit_surface: "patient_app" | "caregiver_app" | "clinic_admin" | "ayati_super_admin" | "api";
      clinic_status: "draft" | "pending_review" | "approved" | "needs_updates" | "archived";
      continuity_actor_type: "patient" | "caregiver" | "clinic_admin" | "ayati_operator" | "system";
      continuity_decision_type:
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
      continuity_signal_severity: "low" | "medium" | "high";
      continuity_signal_type:
        | "delayed_response"
        | "insurance_blocker"
        | "unclear_next_step"
        | "no_show_risk"
        | "follow_up_gap"
        | "caregiver_dependency"
        | "language_barrier";
      inquiry_event_type:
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
      inquiry_status: "new" | "contacted" | "booked" | "needs_more_info" | "not_suitable" | "closed";
      signal_value: "strong" | "good" | "developing" | "not_yet_set";
      urgency_level: "routine" | "soon" | "urgent";
    };
    CompositeTypes: Record<string, never>;
  };
};
