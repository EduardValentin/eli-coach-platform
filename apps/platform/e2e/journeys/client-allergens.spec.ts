import { expect, type Page } from "@playwright/test";

import { test } from "../support/fixtures";

const JOURNEY_TIMEOUT_MS = 240_000;
const NOT_ASKED_HINT =
  "Not asked yet. If she answered in text, it's in Dietary restrictions.";

function allergensOn(page: Page) {
  const coaching = page.getByRole("region", { name: "Coaching", exact: true });
  const field = coaching.getByRole("combobox", { name: "Food allergens" });

  return {
    field,
    noAllergies: coaching.getByRole("checkbox", { name: "No allergies" }),
    chips: coaching
      .getByRole("list", { name: "Chosen allergens" })
      .getByRole("listitem"),
    remove: (name: string) =>
      coaching.getByRole("button", { name: `Remove ${name}` }),
    async add(name: string): Promise<void> {
      await field.fill(name);
      await field.press("Enter");
      await field.press("Escape");
    },
    async save(): Promise<void> {
      await coaching.getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByText("Changes saved").first()).toBeVisible();
      await page.reload();
    },
  };
}

test(
  "the coach saves a client's allergens and the client reads them",
  { tag: "@critical" },
  async ({
    clientProfile,
    coachClientProfile,
    page,
    provisionCoach,
    provisionSubmittedClient,
    publicNav,
    signIn,
    signInAsCoach,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);

    // arrange
    await provisionCoach();
    const client = await provisionSubmittedClient("waiting", "approved");
    const allergens = allergensOn(page);
    await page.goto("/store");
    await signInAsCoach();
    await coachClientProfile.open(client.clientId);
    await expect(allergens.chips).toHaveText(["Milk", "kiwi"]);

    // act
    await allergens.add("mango");
    await allergens.add("Eggs");
    await allergens.save();

    // assert
    await expect(allergens.chips).toHaveText(["Eggs", "Milk", "kiwi", "mango"]);

    // act
    await page.goto("/");
    await publicNav.signOut();
    await signIn();
    await clientProfile.open();

    // assert
    await clientProfile.expectCoachFacts({
      "Food allergens": "Eggs, Milk, kiwi, mango",
    });
  },
);

test(
  "no allergies and never asked stay apart across saves, and unfinished text blocks one",
  { tag: "@completeness" },
  async ({
    coachClientProfile,
    page,
    provisionCoach,
    provisionSubmittedClient,
    signInAsCoach,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);

    // arrange
    await provisionCoach();
    const client = await provisionSubmittedClient("waiting", "approved");
    const allergens = allergensOn(page);
    await page.goto("/store");
    await signInAsCoach();
    await coachClientProfile.open(client.clientId);
    await expect(allergens.chips).toHaveCount(2);

    // act
    await allergens.noAllergies.click();
    await allergens.save();

    // assert
    await expect(allergens.noAllergies).toBeChecked();
    await expect(allergens.chips).toHaveCount(0);
    await expect(allergens.field).not.toHaveAccessibleDescription(
      NOT_ASKED_HINT,
    );

    // act
    await allergens.add("Peanuts");
    await expect(allergens.noAllergies).not.toBeChecked();
    await allergens.remove("Peanuts").click();
    await allergens.field.press("Escape");
    await allergens.save();

    // assert
    await expect(allergens.noAllergies).not.toBeChecked();
    await expect(allergens.field).toHaveAccessibleDescription(NOT_ASKED_HINT);

    // act
    await allergens.field.fill("tree");
    await page
      .getByRole("region", { name: "Coaching", exact: true })
      .getByRole("button", { name: "Save changes" })
      .click();

    // assert
    await expect(allergens.field).toHaveAttribute("aria-invalid", "true");
    await expect(allergens.field).toBeFocused();
    await expect(allergens.field).toHaveValue("tree");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(
      page.getByText("Pick an allergen from the list, or clear this text"),
    ).toBeVisible();
  },
);
