import { describe, expect, it } from "vitest";

import { daysAfter, daysBefore, invitationTimesFor } from "./paid-clients";

const DAY_MS = 24 * 60 * 60 * 1000;

const BOUNDARY_INSTANTS = [
  ["23:30 Europe/Bucharest", "2026-11-10T21:30:00Z"],
  ["00:15 Europe/Bucharest", "2026-11-10T22:15:00Z"],
  ["06:00 Europe/Bucharest", "2026-11-10T04:00:00Z"],
  ["21:00 Europe/Bucharest", "2026-11-10T19:00:00Z"],
  ["23:30 on the last day of a month", "2026-11-30T21:30:00Z"],
  ["the evening before the October 2026 clock change", "2026-10-24T20:30:00Z"],
  ["03:30 after the October 2026 clocks go back", "2026-10-25T01:30:00Z"],
  ["the evening before the March 2027 clock change", "2027-03-27T21:30:00Z"],
  ["04:30 after the March 2027 clocks go forward", "2027-03-28T01:30:00Z"],
] as const;

describe.each(BOUNDARY_INSTANTS)("at %s", (_name, at) => {
  const now = new Date(at);

  it("counts a day back as exactly 24 hours", () => {
    // arrange
    const days = 3;

    // act
    const earlier = daysBefore(now, days);

    // assert
    expect(now.getTime() - earlier.getTime()).toBe(days * DAY_MS);
  });

  it("counts a day forward as exactly 24 hours", () => {
    // arrange
    const days = 14;

    // act
    const later = daysAfter(now, days);

    // assert
    expect(later.getTime() - now.getTime()).toBe(days * DAY_MS);
  });

  it("sends a pending invitation three days back, valid for thirty days", () => {
    // arrange
    const standing = "pending";

    // act
    const times = invitationTimesFor(standing, now);

    // assert
    expect(times).toEqual({
      sentAt: daysBefore(now, 3),
      expiresAt: daysAfter(now, 27),
      emailSentAt: daysBefore(now, 3),
      emailDeliveryFailedAt: null,
    });
  });

  it("sends an expired invitation forty days back, already past its validity", () => {
    // arrange
    const standing = "expired";

    // act
    const times = invitationTimesFor(standing, now);

    // assert
    expect(times.sentAt).toEqual(daysBefore(now, 40));
    expect(times.expiresAt).toEqual(daysBefore(now, 10));
    expect(times.emailSentAt).toEqual(daysBefore(now, 40));
    expect(times.emailDeliveryFailedAt).toBeNull();
  });

  it("marks a failed invitation as undelivered from the day it was sent", () => {
    // arrange
    const standing = "email-failed";

    // act
    const times = invitationTimesFor(standing, now);

    // assert
    expect(times.emailSentAt).toBeNull();
    expect(times.emailDeliveryFailedAt).toEqual(daysBefore(now, 3));
    expect(times.expiresAt).toEqual(daysAfter(now, 27));
  });
});
