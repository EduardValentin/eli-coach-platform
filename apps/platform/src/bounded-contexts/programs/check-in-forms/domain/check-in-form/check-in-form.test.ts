import { describe, expect, it } from "vitest";

import {
  CalendarDay,
  CheckInForm,
  CheckInFormAnswers,
  FormTurn,
} from "./index";

function validAnswers(): CheckInFormAnswers {
  const outcome = CheckInFormAnswers.from({
    overallFeeling: 4,
    energy: 3,
    sleep: 5,
    sessionsDone: 3,
    wentWell: "Hit every squat.",
    wasHard: "Early mornings.",
    pain: false,
    painWhere: "",
    painWhen: "",
    nutritionEase: 2,
    nutritionComment: "",
    anythingElse: "",
  });
  if (outcome.status === "invalid") {
    throw new Error("expected valid answers");
  }

  return outcome.answers;
}

describe("CheckInForm", () => {
  it("carries the plan week and the weekly call of the turn it was sent in", () => {
    // arrange
    const turn = FormTurn.at({
      nextWeeklyCall: {
        id: "call-b",
        startsAt: new Date("2026-12-14T08:00:00.000Z"),
      },
      dayOne: CalendarDay.of(2026, 12, 4),
      today: CalendarDay.of(2026, 12, 11),
    });
    const answers = validAnswers();
    const sentAt = new Date("2026-12-11T09:30:00.000Z");

    // act
    const form = CheckInForm.sent({
      id: "form-1",
      clientId: "client-1",
      programId: "program-1",
      sendId: "send-1",
      sentAt,
      turn,
      answers,
    });

    // assert
    expect(form.toSnapshot()).toEqual({
      id: "form-1",
      clientId: "client-1",
      programId: "program-1",
      sendId: "send-1",
      sentAt,
      planWeek: 2,
      weeklyCallId: "call-b",
      answers: answers.toSnapshot(),
    });
  });

  it("is rebuilt from what was stored and knows its owner", () => {
    // arrange
    const snapshot = {
      id: "form-1",
      clientId: "client-1",
      programId: "program-1",
      sendId: "send-1",
      sentAt: new Date("2026-12-19T16:42:00.000Z"),
      planWeek: 3,
      weeklyCallId: null,
      answers: validAnswers().toSnapshot(),
    };

    // act
    const form = CheckInForm.reconstitute(snapshot);

    // assert
    expect(form.toSnapshot()).toEqual(snapshot);
    expect(form.isOwnedBy(snapshot.clientId)).toBe(true);
    expect(form.isOwnedBy("someone-else")).toBe(false);
  });
});
