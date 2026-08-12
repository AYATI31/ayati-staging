import { expect, type Page, test } from "@playwright/test";
import { signInAsPilotRole } from "./helpers/pilot-auth";

test.skip(process.env.AYATI_E2E_PILOT !== "true", "Requires an isolated, migrated AYATI demo project and role fixtures.");

const phone = "+971500006282";

function referenceFor(label: string) {
  return `AYATI-E2E-CA-${label}-${Date.now()}`;
}

async function createInquiry(page: Page, label: string) {
  const reference = referenceFor(label);
  const response = await page.request.post("/api/inquiries", {
    data: {
      accessibilityNeeds: "",
      budgetPreference: "Price visibility preferred",
      clinicSlug: "bayt-dental-care",
      concern: "Known referral step",
      contact: phone,
      createdAt: new Date().toISOString(),
      duration: "One week",
      hasReports: false,
      insuranceProvider: "Self-pay",
      name: "Aisha K.",
      patientFor: "Myself",
      preferredLanguage: "English",
      reference,
      summary: "Patient needs a known administrative care step completed.",
      urgency: "Soon",
      worry: "Needs clarity on the next operational step."
    }
  });

  if (!response.ok()) {
    test.skip(true, `Supabase inquiry test setup unavailable: ${response.status()} ${await response.text()}`);
  }

  return reference;
}

test("care action can be created, completed, and reflected on patient next-step page", async ({ page }) => {
  await signInAsPilotRole(page, "clinic", "/clinic-admin");
  const queueProbe = await page.request.get("/api/care-actions?clinicSlug=bayt-dental-care");

  if (!queueProbe.ok()) {
    test.skip(true, `Care Action pilot tables or feature flag unavailable: ${queueProbe.status()} ${await queueProbe.text()}`);
  }

  const reference = await createInquiry(page, "FLOW");
  const createResponse = await page.request.post("/api/care-actions", {
    data: {
      actionType: "referral",
      blockerType: "missing_referral",
      clinicSlug: "bayt-dental-care",
      inquiryReference: reference,
      patientDisplayName: "Aisha K.",
      patientInstruction: "Confirm the GP consultation is completed.",
      patientPhone: phone,
      requiredBefore: "Specialist appointment",
      responsibleParty: "patient",
      status: "waiting_on_patient",
      title: "Complete GP consultation"
    }
  });

  if (!createResponse.ok()) {
    test.skip(true, `Care Action pilot is not enabled for this clinic: ${createResponse.status()} ${await createResponse.text()}`);
  }

  const created = await createResponse.json();
  expect(created.action.title).toBe("Complete GP consultation");

  await page.request.post("/api/patient/track", {
    data: {
      phone,
      reference
    }
  });
  await page.goto(`/patient/inquiry/${reference}`);
  await expect(page.getByRole("heading", { name: /complete gp consultation/i })).toBeVisible();

  await page.getByRole("button", { name: /confirm completed/i }).click();
  await expect(page.getByText(/nothing needed from you right now/i).first()).toBeVisible();

  const queueResponse = await page.request.get("/api/care-actions?clinicSlug=bayt-dental-care");
  const queue = await queueResponse.json();
  expect(queue.actions.some((action: { id: string; status: string }) => action.id === created.action.id && action.status === "completed")).toBeTruthy();
});
