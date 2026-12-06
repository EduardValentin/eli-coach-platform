import { describe, expect, it } from "vitest";

import { saveDraftRequestSchema } from "~/bounded-contexts/clients/client-profile/public/onboarding";

import { blankOnboardingDraft } from "./portal-requests";

describe("blankOnboardingDraft", () => {
  it("is a draft the onboarding draft route can read", () => {
    // arrange
    const draft = blankOnboardingDraft();

    // act
    const parsed = saveDraftRequestSchema.safeParse(draft);

    // assert
    expect(parsed.success).toBe(true);
  });
});
