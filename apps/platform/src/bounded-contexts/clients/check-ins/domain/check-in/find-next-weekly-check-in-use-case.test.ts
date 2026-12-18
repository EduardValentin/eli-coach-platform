import { describe, expect, it, vi } from "vitest";

import { CheckIn, type CheckInProps } from "./check-in";
import type { CheckInsPort } from "./check-ins-port";
import { FindNextWeeklyCheckInUseCase } from "./find-next-weekly-check-in-use-case";

const AFTER = new Date("2026-12-07T08:00:00.000Z");

const NEXT_WEEKLY = {
  id: "check-in-2",
  seriesId: "series-1",
  clientId: "client-1",
  startsAt: new Date("2026-12-14T08:00:00.000Z"),
  clientTimeZone: "Europe/Bucharest",
  coachTimeZone: "Europe/Bucharest",
  kind: "recurring",
  recordedStatus: "cancelled",
  initiatedBy: "coach",
  proposedBy: "coach",
  note: null,
  requestedAt: new Date("2026-12-04T12:00:00.000Z"),
  answeredAt: new Date("2026-12-05T12:00:00.000Z"),
  earlierStartsAt: null,
  moves: 0,
  newTimeNote: null,
} satisfies CheckInProps;

function createUseCase(next: CheckIn | null) {
  const checkIns = {
    findNextWeekly: vi.fn().mockResolvedValue(next),
  } satisfies Pick<CheckInsPort, "findNextWeekly">;
  const findNextWeeklyCheckInUseCase = new FindNextWeeklyCheckInUseCase({
    checkInsPort: checkIns,
  });

  return { checkIns, findNextWeeklyCheckInUseCase };
}

describe("FindNextWeeklyCheckInUseCase", () => {
  it("answers the weekly check-in the calls record finds after the instant", async () => {
    // arrange
    const weekly = CheckIn.reconstitute(NEXT_WEEKLY);
    const { checkIns, findNextWeeklyCheckInUseCase } = createUseCase(weekly);

    // act
    const next = await findNextWeeklyCheckInUseCase.execute({
      clientId: "client-1",
      after: AFTER,
    });

    // assert
    expect(next).toBe(weekly);
    expect(checkIns.findNextWeekly).toHaveBeenCalledWith({
      clientId: "client-1",
      after: AFTER,
    });
  });

  it("answers nothing when no weekly check-in is ahead", async () => {
    // arrange
    const { findNextWeeklyCheckInUseCase } = createUseCase(null);

    // act
    const next = await findNextWeeklyCheckInUseCase.execute({
      clientId: "client-1",
      after: AFTER,
    });

    // assert
    expect(next).toBeNull();
  });
});
