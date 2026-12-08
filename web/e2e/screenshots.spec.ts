/**
 * Visual evidence. Runs only when SCREENSHOT_DIR is set, e.g.
 *   SCREENSHOT_DIR=../docs/member-one/screenshots npx playwright test e2e/screenshots.spec.ts
 * Each state is saved as a PNG for manual inspection at phone and desktop widths.
 */
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { analyzePhoto, chooseScenario, signIn } from "./helpers";

const DIR = process.env.SCREENSHOT_DIR;

async function shot(page: Page, name: string) {
  const project = test.info().project.name.includes("phone")
    ? "phone"
    : "desktop";
  await page.screenshot({
    path: path.join(DIR!, `${project}-${name}.png`),
    fullPage: true,
    animations: "disabled",
  });
}

test.skip(!DIR, "set SCREENSHOT_DIR to save screenshots");

test("capture of each required state", async ({ page }) => {
  await signIn(page);
  await shot(page, "01-capture");
  await page
    .getByLabel("Choose a photo")
    .setInputFiles(path.join(__dirname, "fixtures", "meal.png"));
  await shot(page, "02-capture-preview");

  await page.getByRole("button", { name: "Analyze meal" }).click();
  await expect(page.getByTestId("meal-result")).toBeVisible({
    timeout: 15_000,
  });
  await shot(page, "03-result-mixed");

  await page.getByRole("button", { name: "Correct Basmati rice" }).click();
  await shot(page, "04-correction-dialog");
  await page.keyboard.press("Escape");

  await chooseScenario(page, "allergy");
  await page.goto("/profile");
  await page.getByLabel("Peanuts").check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await shot(page, "05-profile");

  await chooseScenario(page, "allergy");
  await page.getByRole("link", { name: "Snap a meal" }).first().click();
  await analyzePhoto(page);
  await shot(page, "06-result-allergy-match");

  await chooseScenario(page, "nomask");
  await page.getByRole("link", { name: "Snap a meal" }).first().click();
  await analyzePhoto(page);
  await shot(page, "07-result-no-masks");

  await page.goto("/history");
  await expect(page.getByTestId("daily-totals")).toBeVisible();
  await shot(page, "08-history");

  await page.goto("/privacy");
  await page.getByRole("button", { name: "Delete my data…" }).click();
  await shot(page, "09-delete-confirm");
});
