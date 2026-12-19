import { describe, expect, it } from "vitest";

import {
  CheckInFormAnswers,
  type CheckInFormDraft,
} from "./check-in-form-answers";

const RATINGS = ["overallFeeling", "energy", "sleep", "nutritionEase"] as const;

function draftWith(changes: Partial<CheckInFormDraft>): CheckInFormDraft {
  return {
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
    ...changes,
  };
}

function snapshotOf(draft: CheckInFormDraft) {
  const outcome = CheckInFormAnswers.from(draft);
  if (outcome.status === "invalid") {
    throw new Error(`expected valid answers, got ${outcome.problems.length}`);
  }

  return outcome.answers.toSnapshot();
}

function problemsOf(draft: CheckInFormDraft) {
  const outcome = CheckInFormAnswers.from(draft);

  return outcome.status === "invalid" ? outcome.problems : [];
}

describe("CheckInFormAnswers", () => {
  it("accepts the twelve answers and trims every text", () => {
    // arrange
    const draft = draftWith({
      wentWell: "  Hit every squat. ",
      wasHard: "\nEarly mornings.\t",
      pain: true,
      painWhere: " Left knee ",
      painWhen: " On stairs ",
      nutritionComment: "  More protein. ",
      anythingElse: " Travelling next week. ",
    });

    // act
    const snapshot = snapshotOf(draft);

    // assert
    expect(snapshot).toEqual({
      overallFeeling: 4,
      energy: 3,
      sleep: 5,
      sessionsDone: 3,
      wentWell: "Hit every squat.",
      wasHard: "Early mornings.",
      pain: true,
      painWhere: "Left knee",
      painWhen: "On stairs",
      nutritionEase: 2,
      nutritionComment: "More protein.",
      anythingElse: "Travelling next week.",
    });
  });

  describe.each(RATINGS)("the %s rating", (field) => {
    it.each([0, 6, 2.5, null])(
      "refuses a rating of %s at its own field",
      (value) => {
        // arrange
        const draft = draftWith({ [field]: value });

        // act
        const problems = problemsOf(draft);

        // assert
        expect(problems).toEqual([
          { field, message: "Choose a number from 1 to 5." },
        ]);
      },
    );
  });

  it.each([-1, 100, 2.5, null])("refuses %s sessions done", (value) => {
    // arrange
    const draft = draftWith({ sessionsDone: value });

    // act
    const problems = problemsOf(draft);

    // assert
    expect(problems).toEqual([
      { field: "sessionsDone", message: "Enter a whole number from 0 to 99." },
    ]);
  });

  it.each([
    [0, 0],
    [99, 99],
    [1e1, 10],
    [-0, 0],
  ])("stores %s sessions done as %s", (value, stored) => {
    // arrange
    const draft = draftWith({ sessionsDone: value });

    // act
    const snapshot = snapshotOf(draft);

    // assert
    expect(snapshot.sessionsDone).toBe(stored);
  });

  it("counts a text of only spaces as empty and a required one as missing", () => {
    // arrange
    const draft = draftWith({
      wentWell: "   ",
      wasHard: "\n\t ",
      anythingElse: "  ",
    });

    // act
    const problems = problemsOf(draft);

    // assert
    expect(problems).toEqual([
      { field: "wentWell", message: "Write a few words." },
      { field: "wasHard", message: "Write a few words." },
    ]);
  });

  it("accepts 2,000 characters after trimming and refuses 2,001", () => {
    // arrange
    const longest = `  ${"a".repeat(2000)}\n`;
    const tooLong = "a".repeat(2001);

    // act
    const accepted = snapshotOf(draftWith({ wentWell: longest }));
    const problems = problemsOf(draftWith({ wasHard: tooLong }));

    // assert
    expect(accepted.wentWell).toBe("a".repeat(2000));
    expect(problems).toEqual([
      { field: "wasHard", message: "Use 2,000 characters or fewer." },
    ]);
  });

  it("asks for where and when only when pain is yes, each at its own field", () => {
    // arrange
    const withPain = draftWith({ pain: true, painWhere: "", painWhen: " " });
    const withoutPain = draftWith({ pain: false, painWhere: "", painWhen: "" });

    // act
    const problemsWithPain = problemsOf(withPain);
    const problemsWithoutPain = problemsOf(withoutPain);

    // assert
    expect(problemsWithPain).toEqual([
      { field: "painWhere", message: "Write a few words." },
      { field: "painWhen", message: "Write a few words." },
    ]);
    expect(problemsWithoutPain).toEqual([]);
  });

  it("stores neither where nor when when pain is no, also when both were typed", () => {
    // arrange
    const draft = draftWith({
      pain: false,
      painWhere: "Left knee",
      painWhen: "On stairs",
    });

    // act
    const snapshot = snapshotOf(draft);

    // assert
    expect(snapshot.painWhere).toBeNull();
    expect(snapshot.painWhen).toBeNull();
  });

  it("refuses where or when over 500 characters", () => {
    // arrange
    const draft = draftWith({
      pain: true,
      painWhere: "a".repeat(501),
      painWhen: ` ${"a".repeat(500)} `,
    });

    // act
    const problems = problemsOf(draft);

    // assert
    expect(problems).toEqual([
      { field: "painWhere", message: "Use 500 characters or fewer." },
    ]);
  });

  it("stores an empty optional answer as nothing and refuses one over 2,000 characters", () => {
    // arrange
    const emptyOptionals = draftWith({
      nutritionComment: " ",
      anythingElse: "",
    });
    const longOptionals = draftWith({
      nutritionComment: "a".repeat(2001),
      anythingElse: "a".repeat(2001),
    });

    // act
    const snapshot = snapshotOf(emptyOptionals);
    const problems = problemsOf(longOptionals);

    // assert
    expect(snapshot.nutritionComment).toBeNull();
    expect(snapshot.anythingElse).toBeNull();
    expect(problems).toEqual([
      { field: "nutritionComment", message: "Use 2,000 characters or fewer." },
      { field: "anythingElse", message: "Use 2,000 characters or fewer." },
    ]);
  });

  it("refuses a text holding a null character at its own field", () => {
    // arrange
    const draft = draftWith({
      wentWell: "Hit every\u0000 squat.",
      wasHard: "Early mornings.",
      pain: true,
      painWhere: "Left\u0000 knee",
      painWhen: "On stairs",
      nutritionComment: "\u0000",
      anythingElse: "Travelling\u0000 next week.",
    });
    const unreadable = "Remove the unreadable character from this answer.";

    // act
    const problems = problemsOf(draft);

    // assert
    expect(problems).toEqual([
      { field: "wentWell", message: unreadable },
      { field: "painWhere", message: unreadable },
      { field: "nutritionComment", message: unreadable },
      { field: "anythingElse", message: unreadable },
    ]);
  });

  it("lists every problem at once, in the form's order", () => {
    // arrange
    const empty: CheckInFormDraft = {
      overallFeeling: null,
      energy: null,
      sleep: null,
      sessionsDone: null,
      wentWell: "",
      wasHard: "",
      pain: null,
      painWhere: "",
      painWhen: "",
      nutritionEase: null,
      nutritionComment: "",
      anythingElse: "",
    };

    // act
    const problems = problemsOf(empty);

    // assert
    expect(problems.map((problem) => problem.field)).toEqual([
      "overallFeeling",
      "energy",
      "sleep",
      "sessionsDone",
      "wentWell",
      "wasHard",
      "pain",
      "nutritionEase",
    ]);
    expect(problems.find((problem) => problem.field === "pain")?.message).toBe(
      "Choose yes or no.",
    );
  });

  it("gives one field's problem for the form's live check", () => {
    // arrange
    const draft = draftWith({ pain: true, painWhere: " " });

    // act
    const whereProblem = CheckInFormAnswers.problemOf("painWhere", draft);
    const sleepProblem = CheckInFormAnswers.problemOf("sleep", draft);

    // assert
    expect(whereProblem).toBe("Write a few words.");
    expect(sleepProblem).toBeNull();
  });
});
