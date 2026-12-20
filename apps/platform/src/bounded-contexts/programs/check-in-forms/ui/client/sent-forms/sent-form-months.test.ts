import { describe, expect, it } from "vitest";

import { groupSentFormsByMonth } from "./sent-form-months";

const form = (id: string, sentAt: string) => ({ id, sentAt });

describe("groupSentFormsByMonth", () => {
  it("groups her forms under their month in her zone, keeping their order", () => {
    // arrange
    const first = form("a", "2026-12-19T16:42:00.000Z");
    const second = form("b", "2026-12-11T05:15:00.000Z");
    const third = form("c", "2026-11-28T15:10:00.000Z");

    // act
    const months = groupSentFormsByMonth(
      [first, second, third],
      "Europe/Bucharest",
    );

    // assert
    expect(months).toEqual([
      { key: "2026-12", label: "December 2026", forms: [first, second] },
      { key: "2026-11", label: "November 2026", forms: [third] },
    ]);
  });

  it("puts a form sent late on a month's last day under the month it was for her", () => {
    // arrange
    const late = form("a", "2026-11-30T22:30:00.000Z");

    // act
    const inBucharest = groupSentFormsByMonth([late], "Europe/Bucharest");
    const inLondon = groupSentFormsByMonth([late], "Europe/London");

    // assert
    expect(inBucharest.map(({ label }) => label)).toEqual(["December 2026"]);
    expect(inLondon.map(({ label }) => label)).toEqual(["November 2026"]);
  });

  it("groups nothing for no forms", () => {
    // arrange
    const none: never[] = [];

    // act
    const months = groupSentFormsByMonth(none, "Europe/Bucharest");

    // assert
    expect(months).toEqual([]);
  });
});
