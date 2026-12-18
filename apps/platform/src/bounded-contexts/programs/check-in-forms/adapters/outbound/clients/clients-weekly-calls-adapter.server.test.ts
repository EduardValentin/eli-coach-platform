import { describe, expect, it } from "vitest";

import type {
  WeeklyCheckInCallDto,
  WeeklyCheckInCallsFacade,
} from "~/bounded-contexts/clients/public/weekly-check-in-calls-facade";

import { ClientsWeeklyCallsAdapter } from "./clients-weekly-calls-adapter.server";

const SENT_AT = new Date("2026-12-07T08:00:00.000Z");

function weeklyCheckInCallsFacadeOver(next: WeeklyCheckInCallDto | null) {
  const asked: { clientId: string; after: string }[] = [];
  const weeklyCheckInCallsFacade: WeeklyCheckInCallsFacade = {
    nextWeeklyCallOf: async (query) => {
      asked.push(query);

      return next;
    },
  };

  return { weeklyCheckInCallsFacade, asked };
}

describe("ClientsWeeklyCallsAdapter.nextAfter", () => {
  it("asks the calls facade with the instant as ISO and reads the answer's time as a date", async () => {
    // arrange
    const { weeklyCheckInCallsFacade, asked } = weeklyCheckInCallsFacadeOver({
      checkInId: "call-14-december",
      startsAt: "2026-12-14T08:00:00.000Z",
    });
    const clientsWeeklyCallsAdapter = new ClientsWeeklyCallsAdapter(
      weeklyCheckInCallsFacade,
    );

    // act
    const next = await clientsWeeklyCallsAdapter.nextAfter({
      clientId: "client-1",
      after: SENT_AT,
    });

    // assert
    expect(next).toEqual({
      id: "call-14-december",
      startsAt: new Date("2026-12-14T08:00:00.000Z"),
    });
    expect(asked).toEqual([
      { clientId: "client-1", after: "2026-12-07T08:00:00.000Z" },
    ]);
  });

  it("answers nothing when the calls facade knows no weekly call ahead", async () => {
    // arrange
    const { weeklyCheckInCallsFacade } = weeklyCheckInCallsFacadeOver(null);
    const clientsWeeklyCallsAdapter = new ClientsWeeklyCallsAdapter(
      weeklyCheckInCallsFacade,
    );

    // act
    const next = await clientsWeeklyCallsAdapter.nextAfter({
      clientId: "client-1",
      after: SENT_AT,
    });

    // assert
    expect(next).toBeNull();
  });
});
