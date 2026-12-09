import type { Page } from "@playwright/test";

import { emailTo, type CapturedEmail } from "../support/email-capture";
import { expect, test } from "../support/fixtures";

const WAITLIST_LANDING_PATH = "/?ff.WAITLIST_MODE=true";
const CONFIRMATION_SUBJECT = "Confirm your email to join the Eli waitlist";
const CONFIRMATION_LINK = /\/waitlist\/confirm#[\w-]+$/;
const SPOTS_LEFT = /(\d+) spots? left/;
const JOURNEY_TIMEOUT_MS = 120_000;

test(
  "a visitor joins the waitlist, confirms her email from the link and takes a reduced-price spot",
  { tag: "@critical" },
  async ({ page, visitorEmail }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);

    // arrange
    await page.goto(WAITLIST_LANDING_PATH);
    const spotsBefore = await readSpotsLeft(page);

    // act
    await page.getByPlaceholder("Enter your email").first().fill(visitorEmail);
    await page.getByRole("button", { name: "Join the list" }).first().click();

    // assert
    await expect(page.getByText("One more step.").first()).toBeVisible();
    const confirmationLink = linkIn(
      await emailTo(visitorEmail, CONFIRMATION_SUBJECT),
      CONFIRMATION_LINK,
    );

    // act
    const confirmationPage = await page.context().newPage();
    await confirmationPage.goto(confirmationLink);

    // assert
    await expect(
      confirmationPage.getByRole("heading", { name: "Confirm your email" }),
    ).toBeVisible();
    await expect(
      confirmationPage.getByRole("button", { name: "Confirm my email" }),
    ).toBeEnabled();
    await page.reload();
    expect(await readSpotsLeft(page)).toBe(spotsBefore);

    // act
    await confirmationPage
      .getByRole("button", { name: "Confirm my email" })
      .click();

    // assert
    const outcomeHeading = confirmationPage.getByRole("heading", {
      name: "You're in.",
    });
    await expect(outcomeHeading).toBeVisible();
    await expect(outcomeHeading).toBeFocused();
    await page.reload();
    expect(await readSpotsLeft(page)).toBe(spotsBefore - 1);

    // act
    await confirmationPage.goto(confirmationLink);

    // assert
    await expect(
      confirmationPage.getByRole("heading", { name: "You're in." }),
    ).toBeVisible();
    await expect(
      confirmationPage.getByRole("button", { name: "Confirm my email" }),
    ).toHaveCount(0);
  },
);

async function readSpotsLeft(page: Page) {
  const counter = page
    .getByRole("status")
    .filter({ hasText: SPOTS_LEFT })
    .first();
  await expect(counter).toBeVisible();
  const [, spots] = SPOTS_LEFT.exec((await counter.textContent()) ?? "") ?? [];

  return Number(spots);
}

function linkIn(email: CapturedEmail, pattern: RegExp): string {
  const link = email.links.find((candidate) => pattern.test(candidate));

  if (!link) {
    throw new Error(`"${email.subject}" carries no link matching ${pattern}.`);
  }

  return link;
}
