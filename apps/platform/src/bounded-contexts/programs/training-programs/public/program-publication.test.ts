import { describe, expect, it } from "vitest";

import {
  programDraftDiscardedAnswerSchema,
  programPublicationRefusedAnswerSchema,
  programPublicationRequestSchema,
  programPublishedAnswerSchema,
} from "./program-publication";

const CLIENT_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

describe("programPublicationRequestSchema", () => {
  it("reads the copy the page last received and the coach's time zone", () => {
    // act
    const parsed = programPublicationRequestSchema.safeParse({
      updatedAt: "2026-12-04T12:00:00.000Z",
      timeZone: "Europe/Bucharest",
    });

    // assert
    expect(parsed.success).toBe(true);
  });

  it.each([
    ["no time zone", { updatedAt: "2026-12-04T12:00:00.000Z" }],
    [
      "an empty time zone",
      { updatedAt: "2026-12-04T12:00:00.000Z", timeZone: "" },
    ],
    ["a copy that is not an instant", { updatedAt: "today", timeZone: "UTC" }],
    [
      "a field the request does not have",
      {
        updatedAt: "2026-12-04T12:00:00.000Z",
        timeZone: "UTC",
        force: true,
      },
    ],
  ])("refuses a request with %s", (_case, request) => {
    // act
    const parsed = programPublicationRequestSchema.safeParse(request);

    // assert
    expect(parsed.success).toBe(false);
  });
});

describe("programPublishedAnswerSchema", () => {
  it("answers published with the program page to open", () => {
    // act
    const parsed = programPublishedAnswerSchema.safeParse({
      status: "published",
      redirectTo: `/coach/clients/${CLIENT_ID}/program`,
    });

    // assert
    expect(parsed.success).toBe(true);
  });
});

describe("programPublicationRefusedAnswerSchema", () => {
  it("names every refusal, with the block it concerns or when publishing opens", () => {
    // act
    const parsed = programPublicationRefusedAnswerSchema.safeParse({
      error: "refused",
      refusals: [
        { code: "no-blocks" },
        { code: "foundation-not-first", blockId: "block-2" },
        { code: "starts-with-deload", blockId: "block-1" },
        { code: "consecutive-deloads", blockId: "block-3" },
        { code: "sessions-without-exercises", blockId: "block-1" },
        { code: "empty-cardio-day", blockId: "block-1" },
        { code: "start-date-not-reached", opensAt: "2026-12-10T08:00:00.000Z" },
        { code: "coaching-ended" },
      ],
    });

    // assert
    expect(parsed.success).toBe(true);
  });

  it.each([
    ["a block refusal without its block", { code: "empty-cardio-day" }],
    ["a start date without when it opens", { code: "start-date-not-reached" }],
    ["an unknown refusal", { code: "open-details-request" }],
  ])("refuses %s", (_case, refusal) => {
    // act
    const parsed = programPublicationRefusedAnswerSchema.safeParse({
      error: "refused",
      refusals: [refusal],
    });

    // assert
    expect(parsed.success).toBe(false);
  });
});

describe("programDraftDiscardedAnswerSchema", () => {
  it("answers discarded with the client's page to open", () => {
    // act
    const parsed = programDraftDiscardedAnswerSchema.safeParse({
      status: "discarded",
      redirectTo: `/coach/clients/${CLIENT_ID}`,
    });

    // assert
    expect(parsed.success).toBe(true);
  });
});
