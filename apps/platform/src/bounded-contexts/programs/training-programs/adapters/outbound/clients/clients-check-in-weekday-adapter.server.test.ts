import { describe, expect, it } from "vitest";

import type {
  CheckInWeekdayDto,
  CheckInWeekdayFacade,
} from "~/bounded-contexts/clients/public/check-in-weekday-facade";

import { ClientsCheckInWeekdayAdapter } from "./clients-check-in-weekday-adapter.server";

function checkInWeekdayFacadeOver(
  preferredCheckInWeekday: CheckInWeekdayDto["preferredCheckInWeekday"],
) {
  const asked: string[] = [];
  const checkInWeekdayFacade: CheckInWeekdayFacade = {
    checkInWeekdayOf: async (clientId) => {
      asked.push(clientId);

      return { clientId, preferredCheckInWeekday };
    },
  };

  return { checkInWeekdayFacade, asked };
}

describe("ClientsCheckInWeekdayAdapter.preferredWeekdayOf", () => {
  it.each([
    ["monday", "mon"],
    ["tuesday", "tue"],
    ["wednesday", "wed"],
    ["thursday", "thu"],
    ["friday", "fri"],
    ["saturday", "sat"],
    ["sunday", "sun"],
  ] as const)(
    "reads her preferred %s as the program's %s",
    async (preferred, weekday) => {
      // arrange
      const { checkInWeekdayFacade } = checkInWeekdayFacadeOver(preferred);
      const clientsCheckInWeekdayAdapter = new ClientsCheckInWeekdayAdapter(
        checkInWeekdayFacade,
      );

      // act
      const answer =
        await clientsCheckInWeekdayAdapter.preferredWeekdayOf("client-1");

      // assert
      expect(answer).toBe(weekday);
    },
  );

  it("answers none when she prefers no weekday, asking clients for the client it was given", async () => {
    // arrange
    const { checkInWeekdayFacade, asked } = checkInWeekdayFacadeOver(null);
    const clientsCheckInWeekdayAdapter = new ClientsCheckInWeekdayAdapter(
      checkInWeekdayFacade,
    );

    // act
    const answer =
      await clientsCheckInWeekdayAdapter.preferredWeekdayOf("client-1");

    // assert
    expect(answer).toBeNull();
    expect(asked).toEqual(["client-1"]);
  });
});
