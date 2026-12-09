import { describe, expect, it } from "vitest";

import { createWaitlistOutcomeEmailContent } from "./waitlist-outcome-email.server";

function outcomeEmail() {
  return createWaitlistOutcomeEmailContent({
    contactEmail: "contact@evoa.fit",
    currentYear: 2026,
    offer: { campaignSlug: "launch", plan: "all-bundles" },
    pricing: "reduced",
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
});
