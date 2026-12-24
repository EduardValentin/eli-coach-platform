import { describe, expect, it } from "vitest";

import type { OpenSlotsFacade } from "~/bounded-contexts/scheduling/public/open-slots-facade";

import { SchedulingCoachTimeZoneAdapter } from "./scheduling-coach-time-zone-adapter.server";

function openSlotsFacadeWithWeekIn(
  timeZone: string,
): Pick<OpenSlotsFacade, "coachWeek"> {
  return {
    coachWeek: async () => ({
      timeZone,
      weekdays: ["monday", "thursday"],
      hours: [9, 10, 11],
    }),
  };
}

describe("SchedulingCoachTimeZoneAdapter.read", () => {
  it("answers the time zone of the coach's week", async () => {
    // arrange
    const schedulingCoachTimeZoneAdapter = new SchedulingCoachTimeZoneAdapter(
      openSlotsFacadeWithWeekIn("Europe/Bucharest"),
    );

    // act
    const timeZone = await schedulingCoachTimeZoneAdapter.read();

    // assert
    expect(timeZone).toBe("Europe/Bucharest");
  });
});
