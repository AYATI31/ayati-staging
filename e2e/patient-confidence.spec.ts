import { expect, type Page, test } from "@playwright/test";
import { signInAsPilotRole } from "./helpers/pilot-auth";

const phone = "+971500006282";

function referenceFor(label: string) {
  return `AYATI-E2E-${label}-${Date.now()}`;
}

async function createInquiry(page: Page, label: string) {
  test.skip(process.env.AYATI_E2E_PILOT !== "true", "Requires an isolated, migrated AYATI demo project.");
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
      name: "AYATI E2E Patient",
      patientFor: "Myself",
      preferredLanguage: "English",
      reference,
      summary: "Patient reports dental pain and wants a clinic to review appointment availability.",
      urgency: "Soon",
      worry: "Unsure which appointment type is suitable"
    }
  });

  if (!response.ok()) {
    test.skip(true, `Could not create Supabase-backed test inquiry: ${response.status()} ${await response.text()}`);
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

test("home exposes one Start Here path and a direct My Care shortcut", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /choose one path/i })).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: /start here tell us what happened/i })).toBeVisible();
  await expect(page.locator("main").getByText("Healthcare confidence layer")).toBeVisible();
  await expect(page.locator('img[alt*="Healthcare coordinator"]')).toHaveCount(0);
  await page.locator("main").getByRole("link", { name: /my care track an existing request/i }).click();
  await expect(page).toHaveURL(/\/patient\/track$/);
  await expect(page.getByRole("heading", { name: /track my care/i })).toBeVisible();
});

test("patient can resume an inquiry using phone and reference", async ({ page }) => {
  const reference = await createInquiry(page, "LOOKUP");

  await page.context().clearCookies();
  await page.goto("/patient/track");
  await page.getByLabel(/phone number/i).fill(phone);
  await page.getByLabel(/reference number/i).fill(reference);
  await page.getByRole("button", { name: /^track$/i }).click();

  await expect(page).toHaveURL(new RegExp(`/patient/inquiry/${reference}$`));
  await expect(page.getByRole("heading", { name: /request received/i })).toBeVisible();
});

test("patient journey renders V2 next-action structure with one current marker", async ({ page }) => {
  const reference = await createInquiry(page, "RAIL");

  await page.goto(`/patient/inquiry/${reference}`);
  await expect(page.getByText("Bayt Dental Care").first()).toBeVisible();
  await expect(page.locator("main").getByText("Next step", { exact: true }).first()).toBeVisible();
  await expect(page.locator("summary", { hasText: /Updates/ })).toBeVisible();
  await expect(page.locator("summary", { hasText: /^Details$/ })).toBeVisible();
  await expect(page.locator("summary", { hasText: /^Support$/ })).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toHaveCount(1);
});

test("Arabic journey keeps RTL direction in simplified patient view", async ({ page }) => {
  const reference = await createInquiry(page, "RTL");

  await page.goto(`/patient/inquiry/${reference}?lang=ar`);
  await expect(page.locator('[dir="rtl"][lang="ar"]').first()).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toHaveCount(1);
});

test("simplified patient status avoids animated current marker", async ({ page }) => {
  const reference = await createInquiry(page, "MOTION");
  await page.emulateMedia({ reducedMotion: "reduce" });

  await page.goto(`/patient/inquiry/${reference}`);
  const animationName = await page.locator('[aria-current="step"]').first().evaluate((element) => {
    return window.getComputedStyle(element).animationName;
  });

  expect(animationName === "none" || animationName === "").toBeTruthy();
});

test("clinic status actions update the patient confidence state and dedupe repeated milestones", async ({ page }) => {
  const reference = await createInquiry(page, "STATUS");

  await page.goto(`/patient/inquiry/${reference}`);
  await expect(page.getByRole("heading", { name: /request received/i })).toBeVisible();

  await signInAsPilotRole(page, "clinic", "/clinic-admin");

  await updateStatus(page, reference, "Needs more info", "insurance details requested");
  await page.reload();
  await expect(page.getByRole("heading", { name: /share insurance details/i })).toBeVisible();

  await updateStatus(page, reference, "Contacted", "appointment option offered");
  await page.reload();
  await expect(page.getByRole("heading", { name: /confirm your appointment/i })).toBeVisible();
  const confirmResponse = page.waitForResponse((response) =>
    response.url().includes(`/api/inquiries/${encodeURIComponent(reference)}/confirm-appointment`) &&
    response.request().method() === "POST"
  );
  await page.getByRole("button", { name: /confirm appointment/i }).click();
  await expect(page.getByText("Appointment confirmed.").first()).toBeVisible();
  expect((await confirmResponse).ok()).toBeTruthy();
  await page.reload();
  await expect(page.getByRole("heading", { name: /booked/i })).toBeVisible();

  await updateStatus(page, reference, "Booked", "appointment booked");
  await updateStatus(page, reference, "Booked", "appointment booked");
  await page.reload();
  await expect(page.getByRole("heading", { name: /booked/i })).toBeVisible();
  await expect(page.locator('section[aria-labelledby="journey-feed-heading"] li', { hasText: "Appointment confirmed" })).toHaveCount(1);

  await updateStatus(page, reference, "Closed", "journey completed");
  await page.reload();
  await expect(page.getByRole("heading", { name: /complete/i })).toBeVisible();
});

test("caregiver switches between linked family journeys", async ({ page }) => {
  test.skip(process.env.AYATI_E2E_PILOT !== "true", "Requires an authenticated caregiver demo fixture.");
  await signInAsPilotRole(page, "caregiver", "/caregiver");
  await expect(page.getByRole("heading", { name: /my family/i })).toBeVisible();

  const familyCards = page.locator('section[aria-label="Dependants"] button');
  await expect(familyCards).toHaveCount(2);
  const secondName = await familyCards.nth(1).locator("span").nth(1).innerText();
  await familyCards.nth(1).click();
  await expect(page.getByRole("heading", { name: secondName })).toBeVisible();
  await expect(page.locator("summary", { hasText: /Journey updates/ })).toBeVisible();
  await expect(page.locator("summary", { hasText: /^Details$/ })).toBeVisible();
  await expect(page.locator("summary", { hasText: /^Support$/ })).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toHaveCount(1);
});
