// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  readRecordingAnswer,
  RECORDING_ANSWER_STORAGE_KEY,
  storeRecordingAnswer,
} from "./recording-answer";

const ANSWERED_AT = "2026-01-15T00:00:00.000Z";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("recording answer", () => {
  it.each(["allowed", "declined"] as const)(
    "keeps the stored %s answer for six calendar months",
    (choice) => {
      // arrange
      keep(JSON.stringify({ choice, answeredAt: ANSWERED_AT }));

      // act, assert
      expect(readRecordingAnswer(new Date("2026-07-14T00:00:00Z"))).toBe(
        choice,
      );
      expect(readRecordingAnswer(new Date("2026-07-15T00:00:01Z"))).toBeNull();
      expect(readRecordingAnswer(new Date("2027-01-15T00:00:00Z"))).toBeNull();
    },
  );

  it("ends on the last day of a month that is too short", () => {
    // arrange
    keep(
      JSON.stringify({
        choice: "allowed",
        answeredAt: "2026-08-31T00:00:00.000Z",
      }),
    );

    // act, assert
    expect(readRecordingAnswer(new Date("2027-02-27T00:00:00Z"))).toBe(
      "allowed",
    );
    expect(readRecordingAnswer(new Date("2027-02-28T00:00:01Z"))).toBeNull();
  });

  it.each([
    ["a value that is not JSON", "x"],
    ["JSON null", "null"],
    ["an empty object", "{}"],
    [
      "an unknown choice",
      JSON.stringify({ choice: "yes", answeredAt: ANSWERED_AT }),
    ],
    [
      "an unreadable time",
      JSON.stringify({ choice: "allowed", answeredAt: "yesterday" }),
    ],
    [
      "a time more than a day ahead",
      JSON.stringify({
        choice: "allowed",
        answeredAt: "2026-02-02T00:00:01.000Z",
      }),
    ],
  ])("counts %s as unanswered and removes it", (_description, storedValue) => {
    // arrange
    keep(storedValue);

    // act, assert
    expect(readRecordingAnswer(new Date("2026-02-01T00:00:00Z"))).toBeNull();
    expect(localStorage.getItem(RECORDING_ANSWER_STORAGE_KEY)).toBeNull();
  });

  it("removes the stored answer once its six months are over", () => {
    // arrange
    const storedValue = JSON.stringify({
      choice: "declined",
      answeredAt: ANSWERED_AT,
    });
    keep(storedValue);

    // act
    readRecordingAnswer(new Date("2026-07-14T00:00:00Z"));
    const keptBeforeExpiry = localStorage.getItem(RECORDING_ANSWER_STORAGE_KEY);
    readRecordingAnswer(new Date("2026-07-15T00:00:01Z"));

    // assert
    expect(keptBeforeExpiry).toBe(storedValue);
    expect(localStorage.getItem(RECORDING_ANSWER_STORAGE_KEY)).toBeNull();
  });

  it("accepts an answer given by a clock up to a day ahead", () => {
    // arrange
    keep(
      JSON.stringify({
        choice: "declined",
        answeredAt: "2026-02-02T00:00:00.000Z",
      }),
    );

    // act, assert
    expect(readRecordingAnswer(new Date("2026-02-01T00:00:00Z"))).toBe(
      "declined",
    );
  });

  it("is unanswered when nothing is stored", () => {
    // act, assert
    expect(readRecordingAnswer(new Date("2026-02-01T00:00:00Z"))).toBeNull();
  });

  it("is unanswered when storage cannot be read", () => {
    // arrange
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });

    // act, assert
    expect(readRecordingAnswer(new Date("2026-02-01T00:00:00Z"))).toBeNull();
  });

  it("does not fail when storage cannot be written", () => {
    // arrange
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("full", "QuotaExceededError");
      });

    // act, assert
    expect(() =>
      storeRecordingAnswer("allowed", new Date(ANSWERED_AT)),
    ).not.toThrow();
    expect(setItem).toHaveBeenCalledOnce();
  });

  it("reads back the answer it stored", () => {
    // act
    storeRecordingAnswer("declined", new Date(ANSWERED_AT));

    // assert
    expect(localStorage.getItem(RECORDING_ANSWER_STORAGE_KEY)).toBe(
      JSON.stringify({ choice: "declined", answeredAt: ANSWERED_AT }),
    );
    expect(readRecordingAnswer(new Date(ANSWERED_AT))).toBe("declined");
  });
});

function keep(storedValue: string): void {
  localStorage.setItem(RECORDING_ANSWER_STORAGE_KEY, storedValue);
}
