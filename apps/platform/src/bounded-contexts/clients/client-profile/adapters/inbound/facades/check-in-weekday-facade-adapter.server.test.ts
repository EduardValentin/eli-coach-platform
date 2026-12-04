import { describe, expect, it } from "vitest";

import type {
  ReadCheckInWeekdayUseCase,
  Weekday,
} from "~/bounded-contexts/clients/client-profile/domain/client-settings";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

import { CheckInWeekdayFacadeAdapter } from "./check-in-weekday-facade-adapter.server";

function checkInWeekdayFacadeAdapterOver(weekday: Weekday | null) {
  const readClientIds: string[] = [];
  let unitsOfWorkOpened = 0;
  const readCheckInWeekdayUseCase = {
    execute: async (clientId: string) => {
      readClientIds.push(clientId);

      return weekday;
    },
  } as unknown as ReadCheckInWeekdayUseCase;
  const unitOfWork: UnitOfWork = async (work) => {
    unitsOfWorkOpened += 1;

    return work();
  };

  return {
    checkInWeekdayFacadeAdapter: new CheckInWeekdayFacadeAdapter({
      readCheckInWeekdayUseCase,
      unitOfWork,
    }),
    readClientIds,
    unitsOfWorkOpened: () => unitsOfWorkOpened,
  };
}

describe("CheckInWeekdayFacadeAdapter", () => {
  it("answers her preferred check-in weekday, naming the client it answers for", async () => {
    // arrange
    const { checkInWeekdayFacadeAdapter, readClientIds } =
      checkInWeekdayFacadeAdapterOver("friday");

    // act
    const dto = await checkInWeekdayFacadeAdapter.checkInWeekdayOf("client-1");

    // assert
    expect(dto).toEqual({
      clientId: "client-1",
      preferredCheckInWeekday: "friday",
    });
    expect(readClientIds).toEqual(["client-1"]);
  });

  it("answers no weekday when she prefers none", async () => {
    // arrange
    const { checkInWeekdayFacadeAdapter } =
      checkInWeekdayFacadeAdapterOver(null);

    // act
    const dto = await checkInWeekdayFacadeAdapter.checkInWeekdayOf("client-1");

    // assert
    expect(dto).toEqual({
      clientId: "client-1",
      preferredCheckInWeekday: null,
    });
  });

  it("reads inside a unit of work, so it joins the caller's", async () => {
    // arrange
    const { checkInWeekdayFacadeAdapter, unitsOfWorkOpened } =
      checkInWeekdayFacadeAdapterOver(null);

    // act
    await checkInWeekdayFacadeAdapter.checkInWeekdayOf("client-1");

    // assert
    expect(unitsOfWorkOpened()).toBe(1);
  });
});
