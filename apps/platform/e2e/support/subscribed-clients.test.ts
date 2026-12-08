import { describe, expect, it } from "vitest";

import { paidThrough } from "./subscribed-clients";

describe("paidThrough", () => {
  it("keeps the payment's day and time three calendar months on", () => {
    // arrange
    const paidAt = new Date("2026-10-03T09:15:00Z");

    // act
    const accessEnd = paidThrough(paidAt);

    // assert
    expect(accessEnd).toEqual(new Date("2027-01-03T09:15:00Z"));
  });

  it("lands on the last day of a shorter month", () => {
    // arrange
    const paidAt = new Date("2026-11-30T18:00:00Z");

    // act
    const accessEnd = paidThrough(paidAt);

    // assert
    expect(accessEnd).toEqual(new Date("2027-02-28T18:00:00Z"));
  });
});

describe("paidThrough at boundary instants", () => {
  it.each([
    ["23:30 Europe/Bucharest", "2026-11-10T21:30:00Z", "2027-02-10T21:30:00Z"],
    ["00:15 Europe/Bucharest", "2026-11-10T22:15:00Z", "2027-02-10T22:15:00Z"],
    ["06:00 Europe/Bucharest", "2026-11-10T04:00:00Z", "2027-02-10T04:00:00Z"],
    ["21:00 Europe/Bucharest", "2026-11-10T19:00:00Z", "2027-02-10T19:00:00Z"],
    [
      "the last day of a long month",
      "2026-12-31T21:30:00Z",
      "2027-03-31T21:30:00Z",
    ],
    [
      "the 31st before a 30-day month",
      "2027-01-31T21:30:00Z",
      "2027-04-30T21:30:00Z",
    ],
    [
      "the 30th before a leap February",
      "2027-11-30T21:30:00Z",
      "2028-02-29T21:30:00Z",
    ],
    [
      "the evening before the October 2026 clock change",
      "2026-10-24T20:30:00Z",
      "2027-01-24T20:30:00Z",
    ],
    [
      "03:30 after the October 2026 clocks go back",
      "2026-10-25T01:30:00Z",
      "2027-01-25T01:30:00Z",
    ],
    [
      "the evening before the March 2027 clock change",
      "2027-03-27T21:30:00Z",
      "2027-06-27T21:30:00Z",
    ],
    [
      "04:30 after the March 2027 clocks go forward",
      "2027-03-28T01:30:00Z",
      "2027-06-28T01:30:00Z",
    ],
  ])("ends three months after a payment at %s", (_name, paid, expected) => {
    // arrange
    const paidAt = new Date(paid);

    // act
    const accessEnd = paidThrough(paidAt);

    // assert
    expect(accessEnd).toEqual(new Date(expected));
  });
});
