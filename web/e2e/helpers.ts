import { expect, type Page } from "@playwright/test";
import path from "node:path";

export const PHOTO = path.join(__dirname, "fixtures", "meal.png");
export const TEXT_FILE = path.join(__dirname, "fixtures", "not-a-photo.txt");

/** Demo sign-in (mock mode only). Goes through the real sign-in form. */
export async function signIn(page: Page): Promise<void> {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill("demo@example.test");
  await page.getByRole("button", { name: "Continue as demo user" }).click();
  await expect(page).toHaveURL("/");
}

/** Chooses a mock scenario through the visible demo banner control, as a user would. */
export async function chooseScenario(
  page: Page,
  scenario: string,
): Promise<void> {
  await page.getByLabel("Scenario").selectOption(scenario);
}

/** Uploads the sample photo, analyzes it and waits for the result heading. */
export async function analyzePhoto(page: Page): Promise<void> {
  await page.getByLabel("Choose a photo").setInputFiles(PHOTO);
  await expect(
    page.getByAltText("Preview of the meal photo you selected"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Analyze meal" }).click();
  await expect(page).toHaveURL(/\/jobs\//);
  await expect(page.getByTestId("meal-result")).toBeVisible({
    timeout: 15_000,
  });
}
