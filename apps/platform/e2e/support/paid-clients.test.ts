import type pg from "pg";
import { describe, expect, it } from "vitest";

import {
  daysAfter,
  daysBefore,
  insertInvitedClientRecords,
  type InvitationStanding,
} from "./paid-clients";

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

type RecordedQuery = { text: string; values: unknown[] };

function recordingPool(): { pool: pg.Pool; queries: RecordedQuery[] } {
  const queries: RecordedQuery[] = [];
  const connection = {
    query: async (text: string, values: unknown[] = []) => {
      queries.push({ text, values });

      return { rows: [{}], rowCount: 1 };
    },
    release: () => undefined,
  };
  const pool = { connect: async () => connection } as unknown as pg.Pool;

  return { pool, queries };
}

async function invitationTimesRecorded(
  standing: InvitationStanding,
  now: Date,
) {
  const { pool, queries } = recordingPool();
  const invitation = {
    id: "invitation-id",
    standing,
    provider: { id: "provider-id", url: "https://example.test/invitation" },
  };

  await insertInvitedClientRecords(
    pool,
    {
      email: "invited@example.test",
      firstName: "Invited",
      lastName: "Client",
      gender: "female",
      dateOfBirth: "1990-01-01",
    },
    { invitation, now },
  );

  const [, , , , sentAt, expiresAt, , , emailSentAt, emailDeliveryFailedAt] =
    queries.find((query) => query.values.includes(invitation.id))!.values;

  return { sentAt, expiresAt, emailSentAt, emailDeliveryFailedAt };
}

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

  it("sends a pending invitation three days back, valid for thirty days", async () => {
    // arrange
    const standing = "pending";

    // act
    const times = await invitationTimesRecorded(standing, now);

    // assert
    expect(times).toEqual({
      sentAt: daysBefore(now, 3),
      expiresAt: daysAfter(now, 27),
      emailSentAt: daysBefore(now, 3),
      emailDeliveryFailedAt: null,
    });
  });

  it("sends an expired invitation forty days back, already past its validity", async () => {
    // arrange
    const standing = "expired";

    // act
    const times = await invitationTimesRecorded(standing, now);

    // assert
    expect(times.sentAt).toEqual(daysBefore(now, 40));
    expect(times.expiresAt).toEqual(daysBefore(now, 10));
    expect(times.emailSentAt).toEqual(daysBefore(now, 40));
    expect(times.emailDeliveryFailedAt).toBeNull();
  });

  it("marks a failed invitation as undelivered from the day it was sent", async () => {
    // arrange
    const standing = "email-failed";

    // act
    const times = await invitationTimesRecorded(standing, now);

    // assert
    expect(times.emailSentAt).toBeNull();
    expect(times.emailDeliveryFailedAt).toEqual(daysBefore(now, 3));
    expect(times.expiresAt).toEqual(daysAfter(now, 27));
  });
});
