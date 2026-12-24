import { describe, expect, it } from "vitest";

import type { SentForm } from "../check-in-form";

import { lastFormOf } from "./form-due-notice";

function formSent(id: string, sentAt: string): SentForm {
  return {
    id,
    sendId: `send-of-${id}`,
    weeklyCallId: null,
    planWeek: 1,
    sentAt: new Date(sentAt),
  };
}

describe("lastFormOf", () => {
  it("answers nothing when she has sent no form", () => {
    // act
    const last = lastFormOf([]);

    // assert
    expect(last).toBeNull();
  });

  it("answers the form she sent last, in whatever order they are listed", () => {
    // arrange
    const first = formSent("form-a", "2026-12-04T09:00:00.000Z");
    const second = formSent("form-b", "2026-12-18T09:00:00.000Z");
    const third = formSent("form-c", "2027-01-01T09:00:00.000Z");

    // act
    const last = [
      lastFormOf([first, second, third]),
      lastFormOf([third, first, second]),
      lastFormOf([second, third, first]),
    ];

    // assert
    expect(last).toEqual([third, third, third]);
  });

  it("answers the same form of two sent at the same instant, in either order", () => {
    // arrange
    const one = formSent("form-a", "2026-12-18T09:00:00.000Z");
    const other = formSent("form-b", "2026-12-18T09:00:00.000Z");

    // act
    const last = [lastFormOf([one, other]), lastFormOf([other, one])];

    // assert
    expect(last).toEqual([other, other]);
  });
});
