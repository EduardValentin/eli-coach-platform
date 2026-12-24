import { describe, expect, it, vi } from "vitest";

import { CheckInForm } from "./check-in-form";
import type { CheckInFormsPort } from "./check-in-forms-port";
import type { FormIncidentsPort } from "./form-incidents-port";
import { RecordCheckInFormOpeningUseCase } from "./record-check-in-form-opening-use-case";

const NOW = new Date("2026-12-09T08:15:00.000Z");

const FORM = CheckInForm.reconstitute({
  id: "form-1",
  clientId: "client-ana",
  programId: "program-1",
  sendId: "send-1",
  sentAt: new Date("2026-12-08T16:42:00.000Z"),
  planWeek: 1,
  weeklyCallId: null,
  answers: {
    overallFeeling: 4,
    energy: 3,
    sleep: 5,
    sessionsDone: 3,
    wentWell: "Hit every squat.",
    wasHard: "Early mornings.",
    pain: true,
    painWhere: "Left knee",
    painWhen: "Going downstairs",
    nutritionEase: 2,
    nutritionComment: null,
    anythingElse: null,
  },
});

function createUseCase() {
  const recordCoachOpening = vi
    .fn<CheckInFormsPort["recordCoachOpening"]>()
    .mockResolvedValue(undefined);
  const formOpeningNotRecorded =
    vi.fn<FormIncidentsPort["formOpeningNotRecorded"]>();

  return {
    recordCoachOpening,
    formOpeningNotRecorded,
    recordCheckInFormOpeningUseCase: new RecordCheckInFormOpeningUseCase({
      checkInFormsPort: {
        findById: async (formId) => (formId === "form-1" ? FORM : null),
        recordCoachOpening,
      },
      formIncidentsPort: { formOpeningNotRecorded },
      clockPort: { now: () => NOW },
    }),
  };
}

describe("RecordCheckInFormOpeningUseCase", () => {
  it("records the opening of the client's form at the clock's moment", async () => {
    // arrange
    const { recordCheckInFormOpeningUseCase, recordCoachOpening } =
      createUseCase();

    // act
    const result = await recordCheckInFormOpeningUseCase.execute({
      clientId: "client-ana",
      formId: "form-1",
    });

    // assert
    expect(result).toEqual({ status: "recorded" });
    expect(recordCoachOpening).toHaveBeenCalledExactlyOnceWith({
      formId: "form-1",
      at: NOW,
    });
  });

  it.each([
    {
      name: "a form nobody sent",
      opening: { clientId: "client-ana", formId: "form-unknown" },
    },
    {
      name: "a form of another client",
      opening: { clientId: "client-maria", formId: "form-1" },
    },
  ])("answers not found for $name and records nothing", async ({ opening }) => {
    // arrange
    const {
      recordCheckInFormOpeningUseCase,
      recordCoachOpening,
      formOpeningNotRecorded,
    } = createUseCase();

    // act
    const result = await recordCheckInFormOpeningUseCase.execute(opening);

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(recordCoachOpening).not.toHaveBeenCalled();
    expect(formOpeningNotRecorded).not.toHaveBeenCalled();
  });

  it("reports an opening that could not be written and answers that it is not recorded", async () => {
    // arrange
    const {
      recordCheckInFormOpeningUseCase,
      recordCoachOpening,
      formOpeningNotRecorded,
    } = createUseCase();
    const failure = new Error("connection terminated");
    recordCoachOpening.mockRejectedValue(failure);

    // act
    const result = await recordCheckInFormOpeningUseCase.execute({
      clientId: "client-ana",
      formId: "form-1",
    });

    // assert
    expect(result).toEqual({ status: "not-recorded" });
    expect(formOpeningNotRecorded).toHaveBeenCalledExactlyOnceWith({
      formId: "form-1",
      error: failure,
    });
  });
});
