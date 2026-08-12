import { expect, type Page } from "@playwright/test";

type PilotRole = "caregiver" | "clinic";

const pilotEmails: Record<PilotRole, string> = {
  caregiver: "caregiver.demo@ayati.invalid",
  clinic: "clinic.demo@ayati.invalid"
};

export async function signInAsPilotRole(page: Page, role: PilotRole, nextPath: string) {
  const password = process.env.AYATI_DEMO_DEFAULT_PASSWORD;
  if (!password) throw new Error("AYATI_DEMO_DEFAULT_PASSWORD is required for pilot E2E tests.");

  await page.goto(`/login?next=${encodeURIComponent(nextPath)}`);
  await page.getByLabel("Email").fill(pilotEmails[role]);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(new RegExp(`${nextPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
}
