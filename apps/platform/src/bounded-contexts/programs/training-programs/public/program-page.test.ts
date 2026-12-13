import { describe, expect, it } from "vitest";

import { presentNextVersion } from "./program-page";

describe("presentNextVersion", () => {
  it.each([
    [{ draftVersionNumber: 2, coachingEnded: false }, "continue-draft"],
    [{ draftVersionNumber: 2, coachingEnded: true }, "continue-draft"],
    [{ draftVersionNumber: null, coachingEnded: true }, "none"],
    [{ draftVersionNumber: null, coachingEnded: false }, "new-version"],
  ] as const)("offers %o as %s", (facts, expected) => {
    // arrange
    const { draftVersionNumber, coachingEnded } = facts;

    // act
    const offer = presentNextVersion({ draftVersionNumber, coachingEnded });

    // assert
    expect(offer).toBe(expected);
  });
});
