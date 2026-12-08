import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { analyzePhoto, chooseScenario, signIn } from "./helpers";

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

async function expectNoSeriousAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(serious.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

test.describe("layout and accessibility", () => {
  test("capture page has a skip link, a labelled photo input and no horizontal scroll", async ({
    page,
  }) => {
    await signIn(page);
    await expect(
      page.getByRole("link", { name: "Skip to main content" }),
    ).toHaveCount(1);
    await expect(page.getByLabel("Choose a photo")).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoSeriousAxeViolations(page);
  });

  test("result page with a mixed meal is readable and has no serious axe violations", async ({
    page,
  }) => {
    await signIn(page);
    await analyzePhoto(page);
    await expectNoHorizontalScroll(page);
    await expectNoSeriousAxeViolations(page);
  });

  test("allergy warning page passes axe", async ({ page }) => {
    await signIn(page);
    await chooseScenario(page, "allergy");
    await analyzePhoto(page);
    await expectNoSeriousAxeViolations(page);
  });

  test("profile, history and privacy pages pass axe with no horizontal scroll", async ({
    page,
  }) => {
    await signIn(page);
    for (const path of ["/profile", "/history", "/privacy"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoHorizontalScroll(page);
      await expectNoSeriousAxeViolations(page);
    }
  });

  test("sign-in page renders with no horizontal scroll", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(
      page.getByRole("heading", { name: "Sign in", level: 1 }),
    ).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  test("signed-out visitors cannot see private data on the page", async ({
    page,
  }) => {
    await page.goto("/profile");
    await expect(page.getByText("Sign in to continue")).toBeVisible();
    await expect(page.getByLabel("Peanuts")).toHaveCount(0);
  });
});
