import { describe, expect, it } from "vitest";

import { zonedDaysPort } from "~test-support/zoned-days";

import { SwapDayReading } from "./swap-day";

const CLIENT_ID = "client-1";
const MONDAY_MORNING = new Date("2026-12-14T08:00:00.000Z");
const MONDAY_NOON = new Date("2026-12-14T12:00:00.000Z");

type Arrangement = { timeZone?: string | null; now?: Date };

function swapDayOf(
  day: string,
  { timeZone = "UTC", now = MONDAY_MORNING }: Arrangement = {},
) {
  const zonesAskedFor: string[] = [];
  const swapDayReading = new SwapDayReading({
    clientTimeZonePort: {
      timeZoneOf: async (clientId) => {
        zonesAskedFor.push(clientId);

        return timeZone;
      },
    },
    zonedDaysPort,
    clockPort: { now: () => now },
  });

  return {
    zonesAskedFor,
    reading: swapDayReading.of({ clientId: CLIENT_ID, day }),
  };
}

describe("SwapDayReading", () => {
  it.each(["2026-12-14", "2026-12-15", "2027-03-01"])(
    "reads %s, today or later on her calendar, with her time zone",
    async (day) => {
      // arrange
      const { reading, zonesAskedFor } = swapDayOf(day);

      // act
      const swapDay = await reading;

      // assert
      expect(swapDay?.day.toIso()).toBe(day);
      expect(swapDay?.timeZone).toBe("UTC");
      expect(zonesAskedFor).toEqual([CLIENT_ID]);
    },
  );

  it("reads no day for yesterday", async () => {
    // arrange
    const { reading } = swapDayOf("2026-12-13");

    // act
    const swapDay = await reading;

    // assert
    expect(swapDay).toBeNull();
  });

  it.each(["2026-02-30", "2026-12-14T08:00:00.000Z", "14/12/2026", ""])(
    "reads no day for %j, which is no calendar day",
    async (day) => {
      // arrange
      const { reading } = swapDayOf(day);

      // act
      const swapDay = await reading;

      // assert
      expect(swapDay).toBeNull();
    },
  );

  it("reads no day for a date that has passed in her time zone while it is still today in UTC", async () => {
    // arrange
    const { reading } = swapDayOf("2026-12-14", {
      timeZone: "Pacific/Auckland",
      now: MONDAY_NOON,
    });

    // act
    const swapDay = await reading;

    // assert
    expect(swapDay).toBeNull();
  });

  it("reads tomorrow in her time zone as her today", async () => {
    // arrange
    const { reading } = swapDayOf("2026-12-15", {
      timeZone: "Pacific/Auckland",
      now: MONDAY_NOON,
    });

    // act
    const swapDay = await reading;

    // assert
    expect(swapDay?.day.toIso()).toBe("2026-12-15");
    expect(swapDay?.timeZone).toBe("Pacific/Auckland");
  });

  it("counts her days in UTC when her record holds no time zone", async () => {
    // arrange
    const { reading } = swapDayOf("2026-12-14", {
      timeZone: null,
      now: MONDAY_NOON,
    });

    // act
    const swapDay = await reading;

    // assert
    expect(swapDay?.day.toIso()).toBe("2026-12-14");
    expect(swapDay?.timeZone).toBe("UTC");
  });

  it("counts her days in UTC when her time zone is one the calendar cannot read", async () => {
    // arrange
    const { reading } = swapDayOf("2026-12-14", {
      timeZone: "Nowhere/Zone",
      now: MONDAY_NOON,
    });

    // act
    const swapDay = await reading;

    // assert
    expect(swapDay?.day.toIso()).toBe("2026-12-14");
    expect(swapDay?.timeZone).toBe("UTC");
  });
});
