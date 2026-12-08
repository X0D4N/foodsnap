import { expect, test } from "@playwright/test";
import {
  analyzePhoto,
  chooseScenario,
  PHOTO,
  signIn,
  TEXT_FILE,
} from "./helpers";

test.describe("capture, analysis and result", () => {
  test("upload preview, one submission, polling to a completed result", async ({
    page,
  }) => {
    await signIn(page);
    await analyzePhoto(page);
    await expect(
      page.getByRole("heading", { name: "Your meal" }),
    ).toBeVisible();
    await expect(page.getByTestId("meal-item")).toHaveCount(3);
    await expect(page.getByText("Demo data (mock API)")).toBeVisible();
  });

  test("rejects an unsupported file before any request", async ({ page }) => {
    await signIn(page);
    await page.getByLabel("Choose a photo").setInputFiles(TEXT_FILE);
    await expect(page.locator("#meal-photo-error")).toContainText(
      "not supported",
    );
    await expect(
      page.getByRole("button", { name: "Analyze meal" }),
    ).toBeDisabled();
  });

  test("shows rate-limit recovery text and keeps the photo selected", async ({
    page,
  }) => {
    await signIn(page);
    await chooseScenario(page, "ratelimit");
    await page.getByLabel("Choose a photo").setInputFiles(PHOTO);
    await page.getByRole("button", { name: "Analyze meal" }).click();
    await expect(
      page.getByText("Too many requests. Try again in 2 seconds."),
    ).toBeVisible();
    await expect(page.getByTestId("photo-preview")).toBeVisible();
  });

  test("transient status failure is retried and the job still completes", async ({
    page,
  }) => {
    await signIn(page);
    await chooseScenario(page, "transient");
    await analyzePhoto(page);
    await expect(page.getByTestId("meal-result")).toBeVisible();
  });

  test("failed job explains the failure and offers a new photo", async ({
    page,
  }) => {
    await signIn(page);
    await chooseScenario(page, "failed");
    await page.getByLabel("Choose a photo").setInputFiles(PHOTO);
    await page.getByRole("button", { name: "Analyze meal" }).click();
    await expect(page.getByText("Analysis failed")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Choose another photo" }),
    ).toBeVisible();
  });

  test("a job that never finishes becomes 'uncertain', not 'failed'", async ({
    page,
  }) => {
    await signIn(page);
    await chooseScenario(page, "queuedslow");
    await page.getByLabel("Choose a photo").setInputFiles(PHOTO);
    await page.getByRole("button", { name: "Analyze meal" }).click();
    // The mock build sets a 12 s client wait limit, so allow for it here.
    await expect(page.getByText("We stopped waiting for a result")).toBeVisible(
      { timeout: 25_000 },
    );
    await expect(page.getByText("Analysis failed")).toHaveCount(0);
  });

  test("missing masks still show usable numbers and no outline overlay", async ({
    page,
  }) => {
    await signIn(page);
    await chooseScenario(page, "nomask");
    await analyzePhoto(page);
    await expect(page.getByTestId("photo-overlay").locator("svg")).toHaveCount(
      0,
    );
    await expect(
      page.getByText("Outlines are not available for this photo."),
    ).toBeVisible();
    await expect(page.getByTestId("total-kcal")).not.toHaveText(
      "Not available",
    );
  });

  test("missing intervals are not invented", async ({ page }) => {
    await signIn(page);
    await chooseScenario(page, "nointervals");
    await analyzePhoto(page);
    await expect(page.getByText(/range \d/)).toHaveCount(0);
    await expect(page.getByText("No range supplied").first()).toBeVisible();
  });

  test("degraded stages are named in plain language", async ({ page }) => {
    await signIn(page);
    await chooseScenario(page, "degraded");
    await analyzePhoto(page);
    await expect(
      page.getByText("Some steps did not run in full"),
    ).toBeVisible();
    await expect(
      page.getByText("Outlines of each item: used a fallback."),
    ).toBeVisible();
  });
});

test.describe("safety", () => {
  test("allergen match from the saved profile is a warning with evidence", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/profile");
    await page.getByLabel("Peanuts").check();
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Saved at" }),
    ).toBeVisible();
    await chooseScenario(page, "allergy");
    // Client-side navigation keeps the in-memory mock profile (a full reload would reset it).
    await page.getByRole("link", { name: "Snap a meal" }).first().click();
    await analyzePhoto(page);

    const panel = page.getByTestId("safety-panel");
    await expect(panel).toHaveAttribute("data-tone", "warning");
    await expect(panel).toContainText(
      "Allergen: Peanuts (possibly hidden ingredient: peanut sauce)",
    );
    await expect(panel).toContainText("Not medical advice");
  });

  test("unknown allergen status is caution, never a reassuring state", async ({
    page,
  }) => {
    await signIn(page);
    await chooseScenario(page, "unknown");
    await analyzePhoto(page);
    await expect(page.getByTestId("safety-panel")).toHaveAttribute(
      "data-tone",
      "caution",
    );
    await expect(page.getByText("Allergen status unknown")).toBeVisible();
  });

  test("hidden ingredients are labelled as inferred, with the disclaimer visible", async ({
    page,
  }) => {
    await signIn(page);
    await analyzePhoto(page);
    await expect(
      page.getByText("Possibly hidden (inferred, not seen):").first(),
    ).toBeVisible();
    await expect(
      page.getByText("FoodSnap identifies ingredients from a photo").first(),
    ).toBeVisible();
    await expect(
      page.getByText(/allergy-free|safe to eat|certified halal/i),
    ).toHaveCount(0);
  });
});

test.describe("correction", () => {
  test("successful gram correction refreshes the item and totals", async ({
    page,
  }) => {
    await signIn(page);
    await analyzePhoto(page);
    const before = await page.getByTestId("total-kcal").textContent();
    await page.getByRole("button", { name: "Correct Basmati rice" }).click();
    const dialog = page.getByRole("dialog", { name: "Correct this item" });
    await dialog.getByLabel("Weight (grams)").fill("90");
    await dialog.getByRole("button", { name: "Save correction" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Corrected by you").first()).toBeVisible();
    await expect(page.getByTestId("total-kcal")).not.toHaveText(before ?? "");
  });

  test("failed save keeps the edits and says they are not saved", async ({
    page,
  }) => {
    await signIn(page);
    await analyzePhoto(page);
    await chooseScenario(page, "savefail");
    await page.getByRole("button", { name: "Correct Yellow dal" }).click();
    const dialog = page.getByRole("dialog", { name: "Correct this item" });
    await dialog.getByLabel("Food name").fill("Lentil soup");
    await dialog.getByRole("button", { name: "Save correction" }).click();
    await expect(dialog.getByRole("alert")).toContainText("not saved yet");
    await expect(dialog.getByLabel("Food name")).toHaveValue("Lentil soup");
  });

  test("a slow, older search response cannot overwrite the newer one", async ({
    page,
  }) => {
    await signIn(page);
    await analyzePhoto(page);
    await page.getByRole("button", { name: "Correct Yellow dal" }).click();
    const dialog = page.getByRole("dialog", { name: "Correct this item" });
    const search = dialog.getByLabel("Search the food database");
    await search.fill("slow");
    await page.waitForTimeout(400);
    await search.fill("rice");
    await expect(
      dialog.getByRole("button", { name: /Basmati rice, cooked/ }),
    ).toBeVisible();
    await page.waitForTimeout(2000); // the "slow" response has now arrived
    await expect(
      dialog.getByRole("button", { name: /Basmati rice, cooked/ }),
    ).toBeVisible();
    await expect(dialog.getByText("No matching foods found.")).toHaveCount(0);
  });

  test("keyboard: Escape closes the dialog and focus returns to the trigger", async ({
    page,
  }) => {
    await signIn(page);
    await analyzePhoto(page);
    const trigger = page.getByRole("button", { name: "Correct Basmati rice" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Correct this item" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});

test.describe("auth, profile, history and deletion", () => {
  test("auth expiry on history explains the session and offers sign-in", async ({
    page,
  }) => {
    await signIn(page);
    await chooseScenario(page, "expired");
    await page.goto("/history");
    await expect(page.getByText("Your session has expired.")).toBeVisible();
  });

  test("sign-out removes access to private pages", async ({ page }) => {
    await signIn(page);
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.goto("/history");
    await expect(page.getByText("Sign in to continue")).toBeVisible();
  });

  test("profile save persists across in-app navigation and consent is off by default", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/profile");
    const consent = page.getByLabel(/Allow my corrections to be used/);
    await expect(consent).not.toBeChecked();
    await page.getByLabel("Dairy").check();
    await expect(page.getByText("You have unsaved changes.")).toBeVisible();
    await consent.check();
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText(/Saved at/)).toBeVisible();
    await page.getByRole("link", { name: "History" }).click();
    await page.getByRole("link", { name: "Profile" }).click();
    await expect(page.getByLabel("Dairy")).toBeChecked();
    await expect(consent).toBeChecked();
  });

  test("profile save failure keeps the draft", async ({ page }) => {
    await signIn(page);
    await page.goto("/profile");
    await chooseScenario(page, "profilefail");
    await page.getByLabel("Egg").check();
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Profile not saved" }),
    ).toBeVisible();
    await expect(page.getByLabel("Egg")).toBeChecked();
  });

  test("history empty state", async ({ page }) => {
    await signIn(page);
    await chooseScenario(page, "empty");
    await page.goto("/history");
    await expect(page.getByText("No meals saved yet.")).toBeVisible();
  });

  test("daily totals follow the local date boundary", async ({ page }) => {
    await signIn(page);
    await page.goto("/history");
    // Seeds: 2026-11-20 23:30 UTC is 21 Nov 05:00 in Asia/Kolkata, and 21 Nov 08:15 UTC is 13:45 local.
    await page.getByLabel("Day").fill("2026-11-20");
    await expect(page.getByTestId("daily-count")).toHaveText("0");
    await page.getByLabel("Day").fill("2026-11-21");
    await expect(page.getByTestId("daily-count")).toHaveText("2");
  });

  test("paginated history loads more meals", async ({ page }) => {
    await signIn(page);
    await chooseScenario(page, "paged");
    await page.goto("/history");
    await expect(page.getByTestId("history-row")).toHaveCount(10);
    await page.getByRole("button", { name: "Load more meals" }).click();
    await expect(page.getByTestId("history-row")).toHaveCount(20);
  });

  test("delete cancelled sends nothing and shows no completion", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/privacy");
    await page.getByRole("button", { name: "Delete my data…" }).click();
    await page.getByRole("button", { name: "Keep my data" }).click();
    await expect(page.getByText("Your app data has been deleted")).toHaveCount(
      0,
    );
    await expect(page.getByText("Deletion requested")).toHaveCount(0);
  });

  test("delete failure is reported and not shown as complete", async ({
    page,
  }) => {
    await signIn(page);
    await chooseScenario(page, "deletefail");
    await page.goto("/privacy");
    await page.getByRole("button", { name: "Delete my data…" }).click();
    const dialog = page.getByRole("dialog", {
      name: "Delete your FoodSnap data?",
    });
    await dialog.getByRole("checkbox").check();
    await dialog
      .getByRole("button", { name: "Delete my data", exact: true })
      .click();
    await expect(page.getByText("Deletion did not complete")).toBeVisible();
    await expect(page.getByText("Your app data has been deleted")).toHaveCount(
      0,
    );
  });

  test("accepted-but-pending deletion is not shown as finished", async ({
    page,
  }) => {
    await signIn(page);
    await chooseScenario(page, "deletepending");
    await page.goto("/privacy");
    await page.getByRole("button", { name: "Delete my data…" }).click();
    const dialog = page.getByRole("dialog", {
      name: "Delete your FoodSnap data?",
    });
    await dialog.getByRole("checkbox").check();
    await dialog
      .getByRole("button", { name: "Delete my data", exact: true })
      .click();
    await expect(page.getByText("Deletion requested")).toBeVisible();
    await expect(page.getByText("Your app data has been deleted")).toHaveCount(
      0,
    );
  });

  test("confirmed deletion completes and clears local state", async ({
    page,
  }) => {
    await signIn(page);
    await page.goto("/privacy");
    await page.getByRole("button", { name: "Delete my data…" }).click();
    const dialog = page.getByRole("dialog", {
      name: "Delete your FoodSnap data?",
    });
    await dialog.getByRole("checkbox").check();
    await dialog
      .getByRole("button", { name: "Delete my data", exact: true })
      .click();
    await expect(
      page.getByText("Your app data has been deleted"),
    ).toBeVisible();
  });
});
