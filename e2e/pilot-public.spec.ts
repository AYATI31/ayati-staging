import { expect, test } from "@playwright/test";

test("public patient entry is compact and has no horizontal overflow", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Choose one path." })).toBeVisible();
  await expect(page.locator("main").getByRole("link")).toHaveCount(4);

  const metrics = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    viewportHeight: window.innerHeight,
    viewportWidth: window.innerWidth,
    width: document.documentElement.scrollWidth
  }));

  expect(metrics.width).toBeLessThanOrEqual(metrics.viewportWidth);
  if (metrics.viewportWidth >= 1024) expect(metrics.height).toBeLessThanOrEqual(metrics.viewportHeight);
});

test("patient tracking asks only for phone and reference", async ({ page }) => {
  await page.goto("/patient/track");

  await expect(page.getByRole("heading", { name: "Track My Care" })).toBeVisible();
  await expect(page.getByLabel("Phone number")).toBeVisible();
  await expect(page.getByLabel("Reference number")).toBeVisible();
  await expect(page.getByRole("button", { name: "Track" })).toBeVisible();
});

test("reference-only journey access reveals verification, not patient data", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/patient/inquiry/AYATI-TEST-ACCESS");

  await expect(page.getByText("Verification needed")).toBeVisible();
  await expect(page.getByLabel("Phone number")).toBeVisible();
});

test("caregiver access stays inside the patient PWA", async ({ page }) => {
  await page.goto("/caregiver");

  await expect(page).toHaveURL(/\/caregiver$/);
  await expect(page.getByRole("heading", { name: "Caregiver access" })).toBeVisible();
  await expect(page.getByLabel("Pilot access code")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open caregiver mode" })).toBeVisible();
});

test("clinic and admin surfaces require staff access", async ({ page }) => {
  for (const path of ["/clinic-admin", "/ayati-admin"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\?next=/);
    await expect(page.getByRole("heading", { name: "Staff access" })).toBeVisible();
  }
});

test("PWA manifest exposes standalone icons", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBeTruthy();

  const manifest = await response.json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons).toEqual(expect.arrayContaining([
    expect.objectContaining({ sizes: "192x192" }),
    expect.objectContaining({ sizes: "512x512" })
  ]));
});
