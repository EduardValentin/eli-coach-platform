import { describe, expect, it } from "vitest";

import type { WaitlistReducedPricing } from "~/bounded-contexts/sales/waitlist/domain/waitlist";

import { createWaitlistConfirmationEmailContent } from "./waitlist-confirmation-email.server";

const CONFIRMATION_URL =
  "https://evoa.fit/waitlist/confirm#Zm9vYmFyYmF6cXV4cXV1eGNvcmdl";
const REDUCED_PRICING_SENTENCE =
  "Reduced-price spots go to the first people who confirm";

function confirmationEmail(reducedPricing: WaitlistReducedPricing) {
  return createWaitlistConfirmationEmailContent({
    confirmationUrl: CONFIRMATION_URL,
    contactEmail: "contact@evoa.fit",
    currentYear: 2026,
    privacyEmail: "privacy@evoa.fit",
    reducedPricing,
  });
}

describe("createWaitlistConfirmationEmailContent", () => {
  it("asks the visitor to confirm her email in the subject", () => {
    // arrange
    // act
    const content = confirmationEmail("offered");

    // assert
    expect(content.subject).toBe("Confirm your email to join the Eli waitlist");
  });

  it.each(["html", "text"] as const)(
    "links the %s version to the confirmation page as a button and a plain link",
    (version) => {
      // arrange
      // act
      const content = confirmationEmail("offered")[version];

      // assert
      expect(content.split(CONFIRMATION_URL).length - 1).toBeGreaterThanOrEqual(
        version === "html" ? 3 : 1,
      );
      expect(content).toContain("Confirm my email");
    },
  );

  it.each(["html", "text"] as const)(
    "says in the %s version that the link works for 30 days",
    (version) => {
      // arrange
      // act
      const content = confirmationEmail("not-offered")[version];

      // assert
      expect(content).toContain("This link works for 30 days.");
    },
  );

  it.each(["html", "text"] as const)(
    "mentions reduced pricing in the %s version when a spot was free at sending",
    (version) => {
      // arrange
      // act
      const content = confirmationEmail("offered")[version];

      // assert
      expect(content).toContain(REDUCED_PRICING_SENTENCE);
    },
  );

  it.each(["html", "text"] as const)(
    "leaves reduced pricing out of the %s version when no spot was free at sending",
    (version) => {
      // arrange
      // act
      const content = confirmationEmail("not-offered")[version];

      // assert
      expect(content).not.toContain("Reduced-price spots");
    },
  );

  it.each<WaitlistReducedPricing>(["offered", "not-offered"])(
    "names no number of spots when reduced pricing is %s",
    (reducedPricing) => {
      // arrange
      // act
      const content = confirmationEmail(reducedPricing);

      // assert
      expect(content.text).not.toMatch(/\d+\s+spots?\b/i);
      expect(content.html).not.toMatch(/\d+\s+spots?\b/i);
    },
  );

  it("tells someone who did not sign up that ignoring the email changes nothing", () => {
    // arrange
    // act
    const content = confirmationEmail("offered");

    // assert
    expect(content.text).toContain(
      "Didn't sign up? Ignore this email and nothing happens.",
    );
  });
});
