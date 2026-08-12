import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

function collectFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const absolutePath = path.join(directory, entry);
    const stat = statSync(absolutePath);

    if (stat.isDirectory()) {
      return collectFiles(absolutePath);
    }

    return absolutePath;
  });
}

test("product screens do not expose debug or internal build labels by default", async ({ page }) => {
  const forbiddenCopy = /debug|mock data|demo storage|local demo|first-version|login placeholder|test workflow/i;

  await page.goto("/");
  await expect(page.locator("body")).not.toContainText(forbiddenCopy);

  await page.goto("/clinic-admin");
  await expect(page.locator("body")).not.toContainText(forbiddenCopy);
});

test("built client assets do not contain service role markers", async () => {
  const staticDir = path.join(process.cwd(), ".next", "static");

  test.skip(!existsSync(staticDir), "Run npm run build before this check.");

  const clientBundle = collectFiles(staticDir)
    .filter((file) => /\.(js|mjs|css)$/.test(file))
    .map((file) => readFileSync(file, "utf8"))
    .join("\n");

  expect(clientBundle).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  expect(clientBundle.toLowerCase()).not.toContain("service_role");
});
