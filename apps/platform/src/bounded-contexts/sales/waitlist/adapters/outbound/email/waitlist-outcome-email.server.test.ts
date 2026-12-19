import { describe, expect, it } from "vitest";

import { createWaitlistOutcomeEmailContent } from "./waitlist-outcome-email.server";

const SAME_EMAIL_LINE =
  "When you book your free assessment call, use this email address so your reduced price applies.";

function outcomeEmail(pricing: "reduced" | "regular" = "reduced") {
  return createWaitlistOutcomeEmailContent({
    contactEmail: "contact@evoa.fit",
    currentYear: 2026,
    offer: { campaignSlug: "launch", plan: "all-bundles" },
    pricing,
    privacyEmail: "privacy@evoa.fit",
  });
}

describe("createWaitlistOutcomeEmailContent", () => {
  it("brands the html header as EVOA", () => {
    // arrange
    // act
    const { html } = outcomeEmail();

    // assert
    expect(html).toContain(">EVOA<");
    expect(html).toContain("letter-spacing:0.24em");
    expect(html).not.toContain("letter-spacing:0.32em");
    expect(html).not.toContain(">ELI<");
  });

  it.each(["html", "text"] as const)(
    "credits Evoa Fitness in the %s footer",
    (version) => {
      // arrange
      // act
      const content = outcomeEmail()[version];

      // assert
      expect(content).toContain("© 2026 Evoa Fitness");
      expect(content).not.toMatch(/© 2026 Evoa(?! Fitness)/);
    },
  );

  it.each(["html", "text"] as const)(
    "asks the reduced-price %s to book with the same email",
    (version) => {
      // arrange
      // act
      const content = outcomeEmail("reduced")[version];

      // assert
      expect(content).toContain(SAME_EMAIL_LINE);
    },
  );

  it.each(["html", "text"] as const)(
    "leaves the same-email line out of the regular-price %s",
    (version) => {
      // arrange
      // act
      const content = outcomeEmail("regular")[version];

      // assert
      expect(content).not.toContain(SAME_EMAIL_LINE);
    },
  );
});
