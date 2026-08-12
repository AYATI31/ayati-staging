import { expect, type Page, test } from "@playwright/test";
import { signInAsPilotRole } from "./helpers/pilot-auth";

test.skip(process.env.AYATI_E2E_PILOT !== "true", "Requires an isolated, migrated AYATI demo project and role fixtures.");

const phone = "+971500006282";

function referenceFor(label: string) {
  return `AYATI-E2E-CONT-${label}-${Date.now()}`;
}

async function createInquiry(page: Page, label: string) {
  const reference = referenceFor(label);
  const response = await page.request.post("/api/inquiries", {
    data: {
      accessibilityNeeds: "",
      budgetPreference: "Price visibility preferred",
      clinicSlug: "bayt-dental-care",
      concern: "Dental pain and appointment request",
      contact: phone,
      createdAt: new Date().toISOString(),
      duration: "Two days",
      hasReports: false,
      insuranceProvider: "Self-pay",
      name: "AYATI Continuity E2E Patient",
      patientFor: "Myself",
      preferredLanguage: "English",
      reference,
      summary: "Patient wants a dental clinic to review appointment availability.",
      urgency: "Soon",
      worry: "Unsure what happens after inquiry submission"
    }
  });

  if (!response.ok()) {
    test.skip(true, `Could not create Supabase-backed continuity test inquiry: ${response.status()} ${await response.text()}`);
  }

  return reference;
}

async function updateStatus(page: Page, reference: string, status: string, statusNote: string) {
  const response = await page.request.patch(`/api/inquiries/${encodeURIComponent(reference)}/status`, {
    data: {
      status,
      statusNote
    }
  });

  expect(response.ok()).toBeTruthy();
}

test.beforeEach(async ({ page }) => {
  await signInAsPilotRole(page, "clinic", "/clinic-admin");
});

test("canonical timeline always includes a request received event", async ({ page }) => {
  const reference = await createInquiry(page, "TIMELINE");
  const response = await page.request.get(`/api/inquiries/${encodeURIComponent(reference)}/timeline`);
  const body = await response.json();

  expect(response.ok()).toBeTruthy();
  expect(body.clinic.length).toBeGreaterThanOrEqual(1);
  expect(body.patient.some((event: { patientSafeStatus: string }) => event.patientSafeStatus === "REQUEST_RECEIVED")).toBeTruthy();
});

test("clinic action writes timeline event and updates patient-safe status", async ({ page }) => {
  const reference = await createInquiry(page, "INSURANCE");

  await updateStatus(page, reference, "Needs more info", "Insurance details requested");

  const timelineResponse = await page.request.get(`/api/inquiries/${encodeURIComponent(reference)}/timeline`);
  const timeline = await timelineResponse.json();
  expect(timeline.patient.some((event: { patientSafeStatus: string }) => event.patientSafeStatus === "ACTION_REQUIRED")).toBeTruthy();

  await page.request.post("/api/patient/track", {
    data: {
      phone,
      reference
    }
  });
  const patientResponse = await page.request.get(`/api/patient/inquiries/${encodeURIComponent(reference)}`);
  const patient = await patientResponse.json();

  expect(patientResponse.ok()).toBeTruthy();
  expect(patient.confidence.headline).toContain("Insurance information needed");
});

test("timeline deduplicates repeated semantic status writes", async ({ page }) => {
  const reference = await createInquiry(page, "DEDUPE");

  await updateStatus(page, reference, "Booked", "Appointment booked");
  await updateStatus(page, reference, "Booked", "Appointment booked");

  const response = await page.request.get(`/api/inquiries/${encodeURIComponent(reference)}/timeline`);
  const body = await response.json();
  const bookedPatientEvents = body.patient.filter((event: { patientSafeStatus: string }) => event.patientSafeStatus === "BOOKED");

  expect(response.ok()).toBeTruthy();
  expect(bookedPatientEvents).toHaveLength(1);
});

test("assignment due updates after assignment save", async ({ page }) => {
  const reference = await createInquiry(page, "DUE");
  const dueAt = new Date(Date.now() + 90 * 60000).toISOString();

  const assignmentResponse = await page.request.patch(`/api/inquiries/${encodeURIComponent(reference)}/assignment`, {
    data: {
      assignedTo: "E2E coordinator",
      currentState: "contacting",
      dueAt,
      priority: "soon"
    }
  });
  expect(assignmentResponse.ok()).toBeTruthy();

  const riskResponse = await page.request.get(`/api/inquiries/${encodeURIComponent(reference)}/risk-signals`);
  const risk = await riskResponse.json();

  expect(riskResponse.ok()).toBeTruthy();
  expect(risk.assignmentDue.source).toBe("explicit");
  expect(new Date(risk.assignmentDue.dueAt).toISOString()).toBe(new Date(dueAt).toISOString());

  const timelineResponse = await page.request.get(`/api/inquiries/${encodeURIComponent(reference)}/timeline`);
  const timeline = await timelineResponse.json();
  expect(timeline.clinic.some((event: { eventType: string }) => event.eventType === "assignment_updated")).toBeTruthy();
});

test("decision endpoint returns evidence-backed operational recommendation", async ({ page }) => {
  const reference = await createInquiry(page, "DECISION");
  const response = await page.request.get(`/api/inquiries/${encodeURIComponent(reference)}/decision`);
  const body = await response.json();

  expect(response.ok()).toBeTruthy();
  expect(body.recommendation).toBeTruthy();
  expect(body.evidence.length).toBeGreaterThanOrEqual(2);
  expect(body.description).not.toContain("diagnosis");
});
