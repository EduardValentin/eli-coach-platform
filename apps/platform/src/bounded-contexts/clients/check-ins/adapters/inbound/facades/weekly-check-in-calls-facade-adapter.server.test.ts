import {
  CheckIn,
  FindNextWeeklyCheckInUseCase,
} from "~/bounded-contexts/clients/check-ins/domain/check-in";
import type { UnitOfWork } from "~/shared/http/unit-of-work";
import { describe, expect, it, vi } from "vitest";

import { WeeklyCheckInCallsFacadeAdapter } from "./weekly-check-in-calls-facade-adapter.server";

const NEXT_WEEKLY = CheckIn.reconstitute({
  id: "6f2b9c1e-4d3a-4e8b-9a7c-1d2e3f4a5b6c",
  seriesId: "3c2b1a09-8f7e-4d6c-9b5a-4f3e2d1c0b9a",
  clientId: "8f9a2c41-3b7e-4d55-9c1a-6e2f0b7d4c02",
  startsAt: new Date("2026-12-14T08:00:00.000Z"),
  clientTimeZone: "Europe/Bucharest",
  coachTimeZone: "Europe/Bucharest",
  kind: "recurring",
  recordedStatus: "approved",
  initiatedBy: "coach",
  proposedBy: "coach",
  note: null,
  requestedAt: new Date("2026-12-04T12:00:00.000Z"),
  answeredAt: new Date("2026-12-04T12:00:00.000Z"),
  earlierStartsAt: null,
  moves: 0,
  newTimeNote: null,
});

function createFacade(next: CheckIn | null) {
  const events: string[] = [];
  const findNextWeeklyCheckInUseCase = new FindNextWeeklyCheckInUseCase({
    checkInsPort: {
      findNextWeekly: async () => {
        events.push("looked up");

        return next;
      },
    },
  });
  const execute = vi.spyOn(findNextWeeklyCheckInUseCase, "execute");
  const unitOfWork: UnitOfWork = async (work) => {
    events.push("opened");
    const result = await work();
    events.push("closed");

    return result;
  };
  const weeklyCheckInCallsFacadeAdapter = new WeeklyCheckInCallsFacadeAdapter({
    findNextWeeklyCheckInUseCase,
    unitOfWork,
  });

  return { events, execute, weeklyCheckInCallsFacadeAdapter };
}

describe("WeeklyCheckInCallsFacadeAdapter#nextWeeklyCallOf", () => {
  it("answers her next weekly call's id and time as an ISO instant", async () => {
    // arrange
    const { events, execute, weeklyCheckInCallsFacadeAdapter } =
      createFacade(NEXT_WEEKLY);

    // act
    const next = await weeklyCheckInCallsFacadeAdapter.nextWeeklyCallOf({
      clientId: NEXT_WEEKLY.clientId,
      after: "2026-12-07T08:00:00.000Z",
    });

    // assert
    expect(next).toEqual({
      checkInId: NEXT_WEEKLY.id,
      startsAt: "2026-12-14T08:00:00.000Z",
    });
    expect(execute).toHaveBeenCalledWith({
      clientId: NEXT_WEEKLY.clientId,
      after: new Date("2026-12-07T08:00:00.000Z"),
    });
    expect(events).toEqual(["opened", "looked up", "closed"]);
  });

  it("answers null when she has none ahead", async () => {
    // arrange
    const { weeklyCheckInCallsFacadeAdapter } = createFacade(null);

    // act
    const next = await weeklyCheckInCallsFacadeAdapter.nextWeeklyCallOf({
      clientId: NEXT_WEEKLY.clientId,
      after: "2026-12-07T08:00:00.000Z",
    });

    // assert
    expect(next).toBeNull();
  });
});
