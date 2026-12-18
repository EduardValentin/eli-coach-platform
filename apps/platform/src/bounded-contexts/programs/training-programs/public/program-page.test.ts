import { describe, expect, it } from "vitest";

import {
  presentNextVersion,
  presentPublishedPlan,
  presentVersionRows,
} from "./program-page";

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

describe("presentPublishedPlan", () => {
  it("presents the plan's moments as ISO text with her check-in weekday, and no now", () => {
    // arrange
    const plan = {
      versionNumber: 2,
      publishedAt: new Date("2027-01-03T22:30:00.000Z"),
      dayOne: new Date("2027-01-04T08:00:00.000Z"),
      blocks: [
        {
          id: "block-1",
          type: "foundation" as const,
          weeks: 4,
          written: true,
          filled: false,
        },
      ],
    };

    // act
    const view = presentPublishedPlan({ plan, checkInWeekday: "fri" });

    // assert
    expect(view).toEqual({
      versionNumber: 2,
      publishedAt: "2027-01-03T22:30:00.000Z",
      dayOne: "2027-01-04T08:00:00.000Z",
      blocks: [
        {
          id: "block-1",
          type: "foundation",
          weeks: 4,
          written: true,
          filled: false,
        },
      ],
      checkInWeekday: "fri",
    });
    expect(view).not.toHaveProperty("now");
  });
});

describe("presentVersionRows", () => {
  it("keeps every version's change note and presents its publish time as ISO text", () => {
    // arrange
    const versions = [
      {
        number: 1,
        status: "superseded",
        publishedAt: new Date("2026-12-04T12:00:00.000Z"),
        changeNote: "",
      },
      {
        number: 2,
        status: "draft",
        publishedAt: null,
        changeNote: "Deload moved a week earlier.",
      },
    ] as const;

    // act
    const rows = presentVersionRows(versions);

    // assert
    expect(rows).toEqual([
      {
        number: 1,
        status: "superseded",
        publishedAt: "2026-12-04T12:00:00.000Z",
        changeNote: "",
      },
      {
        number: 2,
        status: "draft",
        publishedAt: null,
        changeNote: "Deload moved a week earlier.",
      },
    ]);
  });
});
