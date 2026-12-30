import { describe, expect, it } from "vitest";

import {
  emptyAnswers,
  type OnboardingAnswersByForm,
  type OnboardingFormAnswers,
} from "./onboarding-answers";
import { findOnboardingField } from "./onboarding-schema";
import {
  ageOn,
  clearsSafetyScreening,
  cycleModeOf,
  flaggedAnswerIds,
  hasMigraineContraceptionSignal,
  isPregnancyFlagged,
  needsManualScreening,
  PARQ_MAX_AGE,
  PARQ_MIN_AGE,
  PARQ_QUESTION_IDS,
  reportedCycle,
  reportedHealthFlags,
  reportedMealHabits,
  screeningOutcome,
  withholdsNutritionAdvice,
} from "./onboarding-submission";

const NOW = new Date("2026-09-23T00:00:00.000Z");

function clearedSafetyAnswers(): OnboardingFormAnswers {
  return Object.fromEntries(PARQ_QUESTION_IDS.map((id) => [id, "No"]));
}

function answersWithSafety(
  safety: OnboardingFormAnswers,
): OnboardingAnswersByForm {
  const answers = emptyAnswers();
  answers["safety-screening"] = safety;

  return answers;
}

function phaseBasedCycleAnswers(): OnboardingFormAnswers {
  return {
    cycleRegularity: "Yes, and it's regular",
    hormonalContraception: "None",
    lifeStage: ["None of these"],
    perimenopauseOrMenopause: "No",
  };
}

function answersWithCycle(
  cycle: OnboardingFormAnswers,
): OnboardingAnswersByForm {
  const answers = emptyAnswers();
  answers["cycle-context"] = cycle;

  return answers;
}

function answersWithNutrition(
  nutrition: OnboardingFormAnswers,
): OnboardingAnswersByForm {
  const answers = emptyAnswers();
  answers["nutrition-lifestyle"] = nutrition;

  return answers;
}

describe("ageOn", () => {
  it("counts a birthday already passed this year", () => {
    // arrange
    const dateOfBirth = "2000-01-01";

    // act
    const age = ageOn(dateOfBirth, NOW);

    // assert
    expect(age).toBe(26);
  });

  it("holds off a year until the birthday arrives", () => {
    // arrange
    const dateOfBirth = "2000-12-31";

    // act
    const age = ageOn(dateOfBirth, NOW);

    // assert
    expect(age).toBe(25);
  });
});

describe("needsManualScreening", () => {
  it("flags an age below the PAR-Q+ floor", () => {
    // arrange
    const dateOfBirth = `${NOW.getUTCFullYear() - (PARQ_MIN_AGE - 1)}-01-01`;

    // act
    const flagged = needsManualScreening(dateOfBirth, NOW);

    // assert
    expect(flagged).toBe(true);
  });

  it("flags an age above the PAR-Q+ ceiling", () => {
    // arrange
    const dateOfBirth = `${NOW.getUTCFullYear() - (PARQ_MAX_AGE + 1)}-01-01`;

    // act
    const flagged = needsManualScreening(dateOfBirth, NOW);

    // assert
    expect(flagged).toBe(true);
  });

  it("clears an age inside the PAR-Q+ range", () => {
    // arrange
    const dateOfBirth = `${NOW.getUTCFullYear() - 30}-01-01`;

    // act
    const flagged = needsManualScreening(dateOfBirth, NOW);

    // assert
    expect(flagged).toBe(false);
  });
});

describe("clearsSafetyScreening", () => {
  it("clears her when every question is answered No", () => {
    // arrange
    const answers = answersWithSafety(clearedSafetyAnswers());

    // act
    const cleared = clearsSafetyScreening(answers);

    // assert
    expect(cleared).toBe(true);
  });

  it.each([
    ["one question is answered Yes", { heartCondition: "Yes" }],
    ["one question is unanswered", { heartCondition: null }],
  ])("does not clear her when %s", (_label, override) => {
    // arrange
    const answers = answersWithSafety({
      ...clearedSafetyAnswers(),
      ...override,
    });

    // act
    const cleared = clearsSafetyScreening(answers);

    // assert
    expect(cleared).toBe(false);
  });
});

describe("screeningOutcome", () => {
  it("is manual when the age falls outside the PAR-Q+ range, regardless of answers", () => {
    // arrange
    const answers = answersWithSafety(clearedSafetyAnswers());
    const dateOfBirth = `${NOW.getUTCFullYear() - 12}-01-01`;

    // act
    const outcome = screeningOutcome({ answers, dateOfBirth, now: NOW });

    // assert
    expect(outcome).toBe("manual");
  });

  it("is pending while any of the seven questions is unanswered", () => {
    // arrange
    const answers = emptyAnswers();
    const dateOfBirth = `${NOW.getUTCFullYear() - 30}-01-01`;

    // act
    const outcome = screeningOutcome({ answers, dateOfBirth, now: NOW });

    // assert
    expect(outcome).toBe("pending");
  });

  it("is cleared when every question is answered No", () => {
    // arrange
    const answers = answersWithSafety(clearedSafetyAnswers());
    const dateOfBirth = `${NOW.getUTCFullYear() - 30}-01-01`;

    // act
    const outcome = screeningOutcome({ answers, dateOfBirth, now: NOW });

    // assert
    expect(outcome).toBe("cleared");
  });

  it("needs review once any question is answered Yes", () => {
    // arrange
    const answers = answersWithSafety({
      ...clearedSafetyAnswers(),
      heartCondition: "Yes",
    });
    const dateOfBirth = `${NOW.getUTCFullYear() - 30}-01-01`;

    // act
    const outcome = screeningOutcome({ answers, dateOfBirth, now: NOW });

    // assert
    expect(outcome).toBe("needs-review");
  });
});

describe("withholdsNutritionAdvice", () => {
  it("holds nutrition advice back when a chronic condition is diagnosed", () => {
    // arrange
    const answers = answersWithSafety({
      ...clearedSafetyAnswers(),
      chronicConditionDiagnosed: "Yes",
    });

    // act
    const withheld = withholdsNutritionAdvice(answers);

    // assert
    expect(withheld).toBe(true);
  });

  it("holds nutrition advice back when medication is taken for a chronic condition", () => {
    // arrange
    const answers = answersWithSafety({
      ...clearedSafetyAnswers(),
      chronicConditionMedication: "Yes",
    });

    // act
    const withheld = withholdsNutritionAdvice(answers);

    // assert
    expect(withheld).toBe(true);
  });

  it("does not hold nutrition advice back otherwise", () => {
    // arrange
    const answers = answersWithSafety(clearedSafetyAnswers());

    // act
    const withheld = withholdsNutritionAdvice(answers);

    // assert
    expect(withheld).toBe(false);
  });
});

describe("cycleModeOf", () => {
  it("is general for a man, whatever the cycle form holds", () => {
    // arrange
    const answers = answersWithCycle(phaseBasedCycleAnswers());

    // act
    const mode = cycleModeOf(answers, "male");

    // assert
    expect(mode).toBe("general");
  });

  it("is null when the cycle form has no answers", () => {
    // arrange
    const answers = emptyAnswers();

    // act
    const mode = cycleModeOf(answers, "female");

    // assert
    expect(mode).toBeNull();
  });

  it("is adapted on a regular cycle with no combined pill and no perimenopause", () => {
    // arrange
    const answers = answersWithCycle(phaseBasedCycleAnswers());

    // act
    const mode = cycleModeOf(answers, "female");

    // assert
    expect(mode).toBe("adapted");
  });

  it.each([
    ["she gets no period", { cycleRegularity: "No, or very rarely" }],
    ["she is on the combined pill", { hormonalContraception: "Combined pill" }],
    [
      "she is in perimenopause",
      { perimenopauseOrMenopause: "Yes, perimenopause" },
    ],
    ["she is in menopause", { perimenopauseOrMenopause: "Yes, menopause" }],
  ])("is general when %s", (_label, change) => {
    // arrange
    const answers = answersWithCycle({
      ...phaseBasedCycleAnswers(),
      ...change,
    });

    // act
    const mode = cycleModeOf(answers, "female");

    // assert
    expect(mode).toBe("general");
  });

  it.each([
    [
      "contraception she named herself",
      { hormonalContraception: "Something else" },
    ],
    ["a life-stage flag", { lifeStage: ["Pregnant"] }],
    [
      "an unsure answer about perimenopause",
      { perimenopauseOrMenopause: "I'm not sure" },
    ],
  ])("stays adapted with %s", (_label, change) => {
    // arrange
    const answers = answersWithCycle({
      ...phaseBasedCycleAnswers(),
      ...change,
    });

    // act
    const mode = cycleModeOf(answers, "female");

    // assert
    expect(mode).toBe("adapted");
  });
});

describe("hasMigraineContraceptionSignal", () => {
  it("is true when migraines and the combined pill are both flagged", () => {
    // arrange
    const answers = answersWithCycle({
      recurringSymptoms: ["Migraines", "Bloating"],
      hormonalContraception: "Combined pill",
    });

    // act
    const flagged = hasMigraineContraceptionSignal(answers);

    // assert
    expect(flagged).toBe(true);
  });

  it("is false without both signals together", () => {
    // arrange
    const answers = answersWithCycle({
      recurringSymptoms: ["Bloating"],
      hormonalContraception: "Combined pill",
    });

    // act
    const flagged = hasMigraineContraceptionSignal(answers);

    // assert
    expect(flagged).toBe(false);
  });
});

describe("isPregnancyFlagged", () => {
  it("is true when pregnancy is among her life-stage answers", () => {
    // arrange
    const answers = answersWithCycle({ lifeStage: ["Pregnant"] });

    // act
    const flagged = isPregnancyFlagged(answers);

    // assert
    expect(flagged).toBe(true);
  });

  it("is false otherwise", () => {
    // arrange
    const answers = answersWithCycle({ lifeStage: ["None of these"] });

    // act
    const flagged = isPregnancyFlagged(answers);

    // assert
    expect(flagged).toBe(false);
  });
});

describe("reportedHealthFlags", () => {
  const NO_FLAGS = {
    chronicCondition: false,
    chronicMedication: false,
    pregnant: false,
    postpartum: false,
    breastfeeding: false,
  };

  it.each([
    [
      "a diagnosed chronic condition",
      answersWithSafety({ chronicConditionDiagnosed: "Yes" }),
      { chronicCondition: true },
    ],
    [
      "medication for a chronic condition",
      answersWithSafety({ chronicConditionMedication: "Yes" }),
      { chronicMedication: true },
    ],
    [
      "a pregnancy",
      answersWithCycle({ lifeStage: ["Pregnant"] }),
      { pregnant: true },
    ],
    [
      "a recent birth",
      answersWithCycle({ lifeStage: ["Postpartum (in the last 12 months)"] }),
      { postpartum: true },
    ],
    [
      "breastfeeding",
      answersWithCycle({ lifeStage: ["Breastfeeding"] }),
      { breastfeeding: true },
    ],
    ["nothing", answersWithCycle({ lifeStage: ["None of these"] }), {}],
  ])("flags only %s when that is what she reported", (_label, answers, set) => {
    // act
    const flags = reportedHealthFlags(answers);

    // assert
    expect(flags).toEqual({ ...NO_FLAGS, ...set });
  });
});

describe("reportedCycle", () => {
  const REGULAR_CYCLE = {
    cycleRegularity: "Yes, and it's regular",
    cycleLength: 29,
    lastPeriodStart: "2026-12-09",
  };

  it.each([
    [
      "her last period and cycle length on a regular cycle",
      REGULAR_CYCLE,
      { lastPeriodStart: "2026-12-09", cycleLengthDays: 29 },
    ],
    [
      "no cycle length on an irregular cycle, even with one left from before",
      {
        ...REGULAR_CYCLE,
        cycleRegularity: "Yes, but it's irregular",
        cycleLengthMin: 24,
        cycleLengthMax: 40,
      },
      { lastPeriodStart: "2026-12-09", cycleLengthDays: null },
    ],
    [
      "no cycle length when she is not sure of it",
      { ...REGULAR_CYCLE, cycleLengthUnknown: true },
      { lastPeriodStart: "2026-12-09", cycleLengthDays: null },
    ],
    [
      "no last period when she does not remember it",
      { ...REGULAR_CYCLE, lastPeriodUnknown: true },
      { lastPeriodStart: null, cycleLengthDays: 29 },
    ],
    [
      "neither when both answers are missing",
      { cycleRegularity: "Yes, and it's regular" },
      { lastPeriodStart: null, cycleLengthDays: null },
    ],
    [
      "neither without cycle answers",
      {},
      { lastPeriodStart: null, cycleLengthDays: null },
    ],
  ])("reports %s", (_label, cycleAnswers, expected) => {
    // arrange
    const answers = answersWithCycle(cycleAnswers);

    // act
    const cycle = reportedCycle(answers);

    // assert
    expect(cycle).toEqual(expected);
  });
});

describe("reportedMealHabits", () => {
  const MEAL_ANSWERS = {
    mealsPerDay: "Three",
    snacksPerDay: "One",
    firstMeal: "7–9am",
    lastMeal: "6–8pm",
  };

  const MEAL_QUESTION_IDS = Object.keys(MEAL_ANSWERS);

  it.each([
    ["mealsPerDay", "One", { mainMeals: 1 }],
    ["mealsPerDay", "Two", { mainMeals: 2 }],
    ["mealsPerDay", "Three", { mainMeals: 3 }],
    ["mealsPerDay", "Four or more", { mainMeals: 4 }],
    ["snacksPerDay", "None", { snacks: 0 }],
    ["snacksPerDay", "One", { snacks: 1 }],
    ["snacksPerDay", "Two", { snacks: 2 }],
    ["snacksPerDay", "Three or more", { snacks: 3 }],
    ["firstMeal", "Before 7am", { firstMeal: "before-7" }],
    ["firstMeal", "7–9am", { firstMeal: "7-to-9" }],
    ["firstMeal", "9–11am", { firstMeal: "9-to-11" }],
    ["firstMeal", "After 11am", { firstMeal: "after-11" }],
    ["firstMeal", "I usually skip it", { firstMeal: "skipped" }],
    ["lastMeal", "Before 6pm", { lastMeal: "before-18" }],
    ["lastMeal", "6–8pm", { lastMeal: "18-to-20" }],
    ["lastMeal", "8–10pm", { lastMeal: "20-to-22" }],
    ["lastMeal", "After 10pm", { lastMeal: "after-22" }],
  ])("reads %s answered %s", (questionId, answer, expected) => {
    // arrange
    const answers = answersWithNutrition({
      ...MEAL_ANSWERS,
      [questionId]: answer,
    });

    // act
    const habits = reportedMealHabits(answers);

    // assert
    expect(habits).toEqual({
      mainMeals: 3,
      snacks: 1,
      firstMeal: "7-to-9",
      lastMeal: "18-to-20",
      ...expected,
    });
  });

  it.each(MEAL_QUESTION_IDS)(
    "recognises every option the onboarding form offers for %s",
    (questionId) => {
      // arrange
      const offered = (findOnboardingField(questionId)?.options ?? []).map(
        ({ value }) => value,
      );

      // act
      const unrecognised = offered.filter(
        (value) =>
          reportedMealHabits(
            answersWithNutrition({ ...MEAL_ANSWERS, [questionId]: value }),
          ) === null,
      );

      // assert
      expect(offered).not.toEqual([]);
      expect(unrecognised).toEqual([]);
    },
  );

  it.each(MEAL_QUESTION_IDS)(
    "reports no meal habits when one of the four answers is missing: %s",
    (questionId) => {
      // arrange
      const answers = answersWithNutrition(
        Object.fromEntries(
          Object.entries(MEAL_ANSWERS).filter(([id]) => id !== questionId),
        ),
      );

      // act
      const habits = reportedMealHabits(answers);

      // assert
      expect(habits).toBeNull();
    },
  );

  it.each([
    ["an option the form does not offer", "Whenever"],
    ["the name of an object member", "constructor"],
    ["a list", ["Three"]],
    ["null", null],
  ])("reports no meal habits when an answer is %s", (_label, answer) => {
    // arrange
    const answers = answersWithNutrition({
      ...MEAL_ANSWERS,
      mealsPerDay: answer,
    });

    // act
    const habits = reportedMealHabits(answers);

    // assert
    expect(habits).toBeNull();
  });
});

describe("flaggedAnswerIds", () => {
  it("flags every safety question answered Yes and never the declaration", () => {
    // arrange
    const answers: OnboardingAnswersByForm = {
      ...emptyAnswers(),
      "safety-screening": {
        heartCondition: "Yes",
        chestPainOnExertion: "No",
        boneOrJointProblem: "Yes",
        parqDeclaration: true,
      },
    };

    // act
    const flagged = flaggedAnswerIds(answers);

    // assert
    expect(flagged).toEqual([
      { formId: "safety-screening", fieldId: "heartCondition" },
      { formId: "safety-screening", fieldId: "boneOrJointProblem" },
    ]);
  });

  it("flags a pregnant or postpartum life stage", () => {
    // arrange
    const answers: OnboardingAnswersByForm = {
      ...emptyAnswers(),
      "cycle-context": { lifeStage: ["Postpartum (in the last 12 months)"] },
    };

    // act
    const flagged = flaggedAnswerIds(answers);

    // assert
    expect(flagged).toEqual([
      { formId: "cycle-context", fieldId: "lifeStage" },
    ]);
  });

  it("flags migraines only together with the combined pill", () => {
    // arrange
    const withPill: OnboardingAnswersByForm = {
      ...emptyAnswers(),
      "cycle-context": {
        recurringSymptoms: ["Migraines"],
        hormonalContraception: "Combined pill",
      },
    };
    const withoutPill: OnboardingAnswersByForm = {
      ...emptyAnswers(),
      "cycle-context": {
        recurringSymptoms: ["Migraines"],
        hormonalContraception: "None",
      },
    };

    // act
    const flaggedWithPill = flaggedAnswerIds(withPill);
    const flaggedWithoutPill = flaggedAnswerIds(withoutPill);

    // assert
    expect(flaggedWithPill).toEqual([
      { formId: "cycle-context", fieldId: "recurringSymptoms" },
    ]);
    expect(flaggedWithoutPill).toEqual([]);
  });
});
