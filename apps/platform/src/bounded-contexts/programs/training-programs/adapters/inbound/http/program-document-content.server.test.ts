import { describe, expect, it } from "vitest";

import type {
  ClientIdentity,
  ProgramContent,
  VersionDocument,
} from "~/bounded-contexts/programs/training-programs/domain/program";

import { presentPublishedPlan } from "~/bounded-contexts/programs/training-programs/public/program-page";

import { programDocumentContentOf } from "./program-document-content.server";

const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");

const ANA: ClientIdentity = {
  clientId: "client-1",
  firstName: "Ana",
  lastName: "Pop",
  gender: "female",
};

const DOCUMENT: VersionDocument = {
  plan: {
    versionNumber: 2,
    publishedAt: PUBLISHED_AT,
    dayOne: PUBLISHED_AT,
    blocks: [],
  },
  content: {} as ProgramContent,
  guideTexts: { warmUp: "Mine" },
  changeNote: "Squats moved to Friday.",
  level: "beginner",
  language: "ro",
  libraryExercises: [],
  checkInWeekday: "fri",
};

describe("programDocumentContentOf", () => {
  it("holds the version's plan with no now, so it reads the same whenever it is opened", () => {
    // arrange
    const appAddress = "https://evoa.example";

    // act
    const content = programDocumentContentOf(ANA, DOCUMENT, appAddress);

    // assert
    expect(content.plan).toEqual(
      presentPublishedPlan({ plan: DOCUMENT.plan, checkInWeekday: "fri" }),
    );
    expect(content.plan).not.toHaveProperty("now");
    expect(content.clientName).toBe("Ana Pop");
  });

  it("carries the version's guide texts on the reading and its change note beside it", () => {
    // arrange
    const appAddress = "https://evoa.example";

    // act
    const content = programDocumentContentOf(ANA, DOCUMENT, appAddress);

    // assert
    expect(content.reading.guideTexts).toEqual({ warmUp: "Mine" });
    expect(content.changeNote).toBe("Squats moved to Friday.");
  });
});
