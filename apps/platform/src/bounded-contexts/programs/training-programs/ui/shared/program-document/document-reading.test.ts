import { describe, expect, it } from "vitest";

import type { ProgramDocumentContent } from "~/bounded-contexts/programs/training-programs/public/program-document";
import { viewerIsIn } from "~test-support/program-reader";
import { exampleDocumentPlan } from "~test-support/published-program-page";

import { documentReadingOf } from "./document-reading";

function contentPublishedAt(instant: string): ProgramDocumentContent {
  const { plan, reading } = exampleDocumentPlan();

  return {
    plan: { ...plan, dayOne: instant, publishedAt: instant },
    reading,
    changeNote: "",
    clientName: "Ana Pop",
    clientFirstName: "Ana",
    appAddress: "https://evoa.example/eli-coach-platform",
  };
}

describe("the dates of a version's document", () => {
  it.each([
    ["2027-01-03T22:30:00.000Z", 3],
    ["2027-01-03T23:59:59.999Z", 3],
    ["2027-01-04T00:00:00.000Z", 4],
  ])(
    "dates a version published at %s on %i January in UTC, wherever the viewer is",
    (publishedAt, day) => {
      // arrange
      viewerIsIn("Pacific/Auckland");
      const content = contentPublishedAt(publishedAt);

      // act
      const reading = documentReadingOf(content);

      // assert
      expect(reading.publishedOn.parts()).toEqual({
        year: 2027,
        month: 1,
        day,
      });
      expect(reading.calendar.blockSpan(0).firstDay.parts()).toEqual({
        year: 2027,
        month: 1,
        day,
      });
    },
  );

  it("holds no today and no now", () => {
    // arrange
    const content = contentPublishedAt("2027-01-03T22:30:00.000Z");

    // act
    const reading = documentReadingOf(content);

    // assert
    expect(reading).not.toHaveProperty("today");
    expect(reading.plan).not.toHaveProperty("now");
  });
});
