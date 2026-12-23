import { describe, expect, it, vi } from "vitest";

import type { CheckInFormsPort } from "./check-in-forms-port";
import type { SentForm, WeeklyCall } from "./form-turn";
import type { PublishedProgram } from "./published-program-port";
import { ReadOwnCheckInFormUseCase } from "./read-own-check-in-form-use-case";

const NOW = new Date("2026-12-05T10:00:00.000Z");
const PROGRAM: PublishedProgram = {
  programId: "program-1",
  dayOne: new Date("2026-12-04T12:00:00.000Z"),
};
const NEXT_CALL: WeeklyCall = {
  id: "call-7-dec",
  startsAt: new Date("2026-12-07T08:00:00.000Z"),
};
const SENT: SentForm[] = [
  {
    id: "form-1",
    sendId: "send-1",
    weeklyCallId: null,
    planWeek: 1,
    sentAt: new Date("2026-12-04T18:00:00.000Z"),
  },
];

function createReadOwnCheckInForm(facts: {
  clientId: string | null;
  program: PublishedProgram | null;
}) {
  const weeklyCalls = { nextAfter: vi.fn().mockResolvedValue(NEXT_CALL) };
  const checkInForms = {
    listSent: vi.fn().mockResolvedValue(SENT),
  } satisfies Pick<CheckInFormsPort, "listSent">;

  return {
    weeklyCalls,
    checkInForms,
    readOwnCheckInFormUseCase: new ReadOwnCheckInFormUseCase({
      ownClientPort: { clientIdOf: async () => facts.clientId },
      publishedProgramPort: { findFor: async () => facts.program },
      weeklyCallsPort: weeklyCalls,
      checkInFormsPort: checkInForms,
      clockPort: { now: () => NOW },
    }),
  };
}

describe("ReadOwnCheckInFormUseCase", () => {
  it("answers no form for a subject who is no client", async () => {
    // arrange
    const { readOwnCheckInFormUseCase } = createReadOwnCheckInForm({
      clientId: null,
      program: PROGRAM,
    });

    // act
    const reading = await readOwnCheckInFormUseCase.execute({
      authSubjectId: "subject-1",
    });

    // assert
    expect(reading).toEqual({ status: "no-form" });
  });

  it("answers no form while her program is not published", async () => {
    // arrange
    const { readOwnCheckInFormUseCase } = createReadOwnCheckInForm({
      clientId: "client-1",
      program: null,
    });

    // act
    const reading = await readOwnCheckInFormUseCase.execute({
      authSubjectId: "subject-1",
    });

    // assert
    expect(reading).toEqual({ status: "no-form" });
  });

  it("answers day 1, the server's now, her next weekly call and what her sent forms counted for", async () => {
    // arrange
    const { readOwnCheckInFormUseCase, checkInForms } =
      createReadOwnCheckInForm({ clientId: "client-1", program: PROGRAM });

    // act
    const reading = await readOwnCheckInFormUseCase.execute({
      authSubjectId: "subject-1",
    });

    // assert
    expect(reading).toEqual({
      status: "form",
      clientId: "client-1",
      now: NOW,
      dayOne: PROGRAM.dayOne,
      nextWeeklyCall: NEXT_CALL,
      sentForms: SENT,
    });
    expect(checkInForms.listSent).toHaveBeenCalledWith("client-1");
  });

  it("asks for her next weekly call after the server's now", async () => {
    // arrange
    const { readOwnCheckInFormUseCase, weeklyCalls } = createReadOwnCheckInForm(
      { clientId: "client-1", program: PROGRAM },
    );

    // act
    await readOwnCheckInFormUseCase.execute({ authSubjectId: "subject-1" });

    // assert
    expect(weeklyCalls.nextAfter).toHaveBeenCalledWith({
      clientId: "client-1",
      after: NOW,
    });
  });
});
