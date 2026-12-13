import { describe, expect, it } from "vitest";

import {
  discardAnswerReaders,
  programDraftDiscardedAnswerSchema,
  programPublicationRefusedAnswerSchema,
  programPublicationRequestSchema,
  programPublishedAnswerSchema,
  publishAnswerReaders,
} from "./program-publication";

const CLIENT_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

const NOW = "2027-01-04T12:00:00.000Z";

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
      now: NOW,
    });

    // assert
    expect(parsed.success).toBe(true);
  });

  it.each([
    {
      code: "started-block-missing",
      originId: "hypertrophy",
      place: 2,
      type: "hypertrophy",
    },
    { code: "started-block-out-of-place", blockId: "hypertrophy", place: 2 },
    { code: "ended-block-length-changed", blockId: "foundation", weeks: 4 },
    {
      code: "block-shorter-than-weeks-run",
      blockId: "hypertrophy",
      weeksRun: 4,
    },
  ])("names a draft that would move her: $code", (refusal) => {
    // act
    const parsed = programPublicationRefusedAnswerSchema.safeParse({
      error: "refused",
      refusals: [refusal],
      now: NOW,
    });

    // assert
    expect(parsed).toEqual({
      success: true,
      data: { error: "refused", refusals: [refusal], now: NOW },
    });
  });

  it("refuses an answer without the server's now", () => {
    // act
    const parsed = programPublicationRefusedAnswerSchema.safeParse({
      error: "refused",
      refusals: [{ code: "coaching-ended" }],
    });

    // assert
    expect(parsed.success).toBe(false);
  });

  it.each([
    ["a block refusal without its block", { code: "empty-cardio-day" }],
    ["a start date without when it opens", { code: "start-date-not-reached" }],
    ["an unknown refusal", { code: "open-details-request" }],
    [
      "a missing started block without its type",
      { code: "started-block-missing", originId: "hypertrophy", place: 2 },
    ],
    [
      "a block held too short without the weeks run",
      { code: "block-shorter-than-weeks-run", blockId: "hypertrophy" },
    ],
  ])("refuses %s", (_case, refusal) => {
    // act
    const parsed = programPublicationRefusedAnswerSchema.safeParse({
      error: "refused",
      refusals: [refusal],
      now: NOW,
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

describe("publishAnswerReaders", () => {
  it("reads a publish as saved with the program page to open", () => {
    // act
    const read = publishAnswerReaders.savedAnswer.safeParse({
      status: "published",
      redirectTo: `/coach/clients/${CLIENT_ID}/program`,
    });

    // assert
    expect(read).toMatchObject({
      success: true,
      data: { redirectTo: `/coach/clients/${CLIENT_ID}/program` },
    });
  });

  it("reads the server's refusals as refused, listing them with the server's now", () => {
    // arrange
    const refusals = [
      { code: "empty-cardio-day", blockId: "block-1" },
      { code: "start-date-not-reached", opensAt: "2026-12-10T08:00:00.000Z" },
      { code: "ended-block-length-changed", blockId: "foundation", weeks: 4 },
    ];

    // act
    const read = publishAnswerReaders.refusedAnswer.safeParse({
      error: "refused",
      refusals,
      now: NOW,
    });

    // assert
    expect(read).toEqual({
      success: true,
      data: { problems: { kind: "refused", refusals, now: NOW } },
    });
  });

  it.each(["changed-elsewhere", "not-a-draft"])(
    "reads %s as refused because the draft changed elsewhere",
    (error) => {
      // act
      const read = publishAnswerReaders.refusedAnswer.safeParse({ error });

      // assert
      expect(read).toEqual({
        success: true,
        data: { problems: { kind: "changed-elsewhere" } },
      });
    },
  );

  it.each([
    ["no program", { error: "no-program" }],
    ["a refused submission", { status: "refused", httpStatus: 500 }],
    ["an unreachable server", { status: "unreachable" }],
    ["nothing", undefined],
  ])("reads %s as neither saved nor refused", (_case, answer) => {
    // act
    const saved = publishAnswerReaders.savedAnswer.safeParse(answer);
    const refused = publishAnswerReaders.refusedAnswer.safeParse(answer);

    // assert
    expect([saved.success, refused.success]).toEqual([false, false]);
  });
});

describe("discardAnswerReaders", () => {
  it("reads a discard as saved with the client's page to open", () => {
    // act
    const read = discardAnswerReaders.savedAnswer.safeParse({
      status: "discarded",
      redirectTo: `/coach/clients/${CLIENT_ID}`,
    });

    // assert
    expect(read).toMatchObject({
      success: true,
      data: { redirectTo: `/coach/clients/${CLIENT_ID}` },
    });
  });

  it("reads a draft that is no longer a draft as refused", () => {
    // act
    const read = discardAnswerReaders.refusedAnswer.safeParse({
      error: "not-a-draft",
    });

    // assert
    expect(read).toEqual({
      success: true,
      data: { problems: "not-a-draft" },
    });
  });

  it.each([
    ["no program", { error: "no-program" }],
    ["a refused submission", { status: "refused", httpStatus: 500 }],
    ["an unreachable server", { status: "unreachable" }],
  ])("reads %s as neither saved nor refused", (_case, answer) => {
    // act
    const saved = discardAnswerReaders.savedAnswer.safeParse(answer);
    const refused = discardAnswerReaders.refusedAnswer.safeParse(answer);

    // assert
    expect([saved.success, refused.success]).toEqual([false, false]);
  });
});
