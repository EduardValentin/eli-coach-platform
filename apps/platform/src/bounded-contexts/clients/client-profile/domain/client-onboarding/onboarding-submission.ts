import type { ClientGender } from "./client-gender";
import type { CycleMode } from "../client-profile";

import type {
  OnboardingAnswer,
  OnboardingAnswersByForm,
  OnboardingQuestionId,
} from "./onboarding-answers";
import type { OnboardingConsents } from "./onboarding-consents";
import {
  BREASTFEEDING_VALUE,
  POSTPARTUM_VALUE,
  PREGNANT_VALUE,
  REGULAR_PERIOD_VALUE,
} from "./onboarding-schema";

export type OnboardingSubmission = {
  answers: OnboardingAnswersByForm;
  consents: OnboardingConsents;
  submittedAt: Date;
};

export const PARQ_MIN_AGE = 15;

export const PARQ_MAX_AGE = 69;

export const PARQ_QUESTION_IDS: readonly string[] = [
  "heartCondition",
  "chestPainOnExertion",
  "dizzinessOrFainting",
  "chronicConditionDiagnosed",
  "chronicConditionMedication",
  "boneOrJointProblem",
  "doctorProhibitedActivity",
];

export type ScreeningOutcome =
  "manual" | "cleared" | "needs-review" | "pending";

export function ageOn(dateOfBirth: string, now: Date): number {
  const birthDate = new Date(dateOfBirth);
  const yearsSinceBirthYear = now.getUTCFullYear() - birthDate.getUTCFullYear();
  const monthsSinceBirthMonth = now.getUTCMonth() - birthDate.getUTCMonth();
  const beforeBirthdayThisYear =
    monthsSinceBirthMonth < 0 ||
    (monthsSinceBirthMonth === 0 && now.getUTCDate() < birthDate.getUTCDate());

  return beforeBirthdayThisYear ? yearsSinceBirthYear - 1 : yearsSinceBirthYear;
}

export function needsManualScreening(dateOfBirth: string, now: Date): boolean {
  const age = ageOn(dateOfBirth, now);

  return age < PARQ_MIN_AGE || age > PARQ_MAX_AGE;
}

export type ReportedHealthFlags = {
  chronicCondition: boolean;
  chronicMedication: boolean;
  pregnant: boolean;
  postpartum: boolean;
  breastfeeding: boolean;
};

export function reportedHealthFlags(
  answers: OnboardingAnswersByForm,
): ReportedHealthFlags {
  const safety = answers["safety-screening"];
  const { lifeStage } = answers["cycle-context"];
  const lifeStages = Array.isArray(lifeStage) ? lifeStage : [];

  return {
    chronicCondition: safety.chronicConditionDiagnosed === "Yes",
    chronicMedication: safety.chronicConditionMedication === "Yes",
    pregnant: lifeStages.includes(PREGNANT_VALUE),
    postpartum: lifeStages.includes(POSTPARTUM_VALUE),
    breastfeeding: lifeStages.includes(BREASTFEEDING_VALUE),
  };
}

export type ReportedCycle = {
  lastPeriodStart: string | null;
  cycleLengthDays: number | null;
};

export function reportedCycle(answers: OnboardingAnswersByForm): ReportedCycle {
  const {
    cycleRegularity,
    cycleLength,
    cycleLengthUnknown,
    lastPeriodStart,
    lastPeriodUnknown,
  } = answers["cycle-context"];
  const knowsLastPeriod =
    typeof lastPeriodStart === "string" && lastPeriodUnknown !== true;
  const knowsCycleLength =
    cycleRegularity === REGULAR_PERIOD_VALUE &&
    typeof cycleLength === "number" &&
    cycleLengthUnknown !== true;

  return {
    lastPeriodStart: knowsLastPeriod ? lastPeriodStart : null,
    cycleLengthDays: knowsCycleLength ? cycleLength : null,
  };
}

export type MealHabits = {
  mainMeals: 1 | 2 | 3 | 4;
  snacks: 0 | 1 | 2 | 3;
  firstMeal: "before-7" | "7-to-9" | "9-to-11" | "after-11" | "skipped";
  lastMeal: "before-18" | "18-to-20" | "20-to-22" | "after-22";
};

const MAIN_MEALS_BY_ANSWER: Record<string, MealHabits["mainMeals"]> = {
  One: 1,
  Two: 2,
  Three: 3,
  "Four or more": 4,
};

const SNACKS_BY_ANSWER: Record<string, MealHabits["snacks"]> = {
  None: 0,
  One: 1,
  Two: 2,
  "Three or more": 3,
};

const FIRST_MEAL_BY_ANSWER: Record<string, MealHabits["firstMeal"]> = {
  "Before 7am": "before-7",
  "7–9am": "7-to-9",
  "9–11am": "9-to-11",
  "After 11am": "after-11",
  "I usually skip it": "skipped",
};

const LAST_MEAL_BY_ANSWER: Record<string, MealHabits["lastMeal"]> = {
  "Before 6pm": "before-18",
  "6–8pm": "18-to-20",
  "8–10pm": "20-to-22",
  "After 10pm": "after-22",
};

function valueOfAnswer<Value>(
  valuesByAnswer: Record<string, Value>,
  answer: OnboardingAnswer | undefined,
): Value | null {
  if (typeof answer !== "string") return null;

  return Object.hasOwn(valuesByAnswer, answer)
    ? (valuesByAnswer[answer] ?? null)
    : null;
}

export function reportedMealHabits(
  answers: OnboardingAnswersByForm,
): MealHabits | null {
  const nutrition = answers["nutrition-lifestyle"];
  const mainMeals = valueOfAnswer(MAIN_MEALS_BY_ANSWER, nutrition.mealsPerDay);
  const snacks = valueOfAnswer(SNACKS_BY_ANSWER, nutrition.snacksPerDay);
  const firstMeal = valueOfAnswer(FIRST_MEAL_BY_ANSWER, nutrition.firstMeal);
  const lastMeal = valueOfAnswer(LAST_MEAL_BY_ANSWER, nutrition.lastMeal);

  if (
    mainMeals === null ||
    snacks === null ||
    firstMeal === null ||
    lastMeal === null
  )
    return null;

  return { mainMeals, snacks, firstMeal, lastMeal };
}

export function withholdsNutritionAdvice(
  answers: OnboardingAnswersByForm,
): boolean {
  const { chronicCondition, chronicMedication } = reportedHealthFlags(answers);

  return chronicCondition || chronicMedication;
}

export function clearsSafetyScreening(
  answers: OnboardingAnswersByForm,
): boolean {
  const safety = answers["safety-screening"];

  return PARQ_QUESTION_IDS.every((id) => safety[id] === "No");
}

export type ScreeningOutcomeInput = {
  answers: OnboardingAnswersByForm;
  dateOfBirth: string;
  now: Date;
};

export function screeningOutcome({
  answers,
  dateOfBirth,
  now,
}: ScreeningOutcomeInput): ScreeningOutcome {
  if (needsManualScreening(dateOfBirth, now)) return "manual";

  const safety = answers["safety-screening"];
  const responses = PARQ_QUESTION_IDS.map((id) => safety[id]);

  if (responses.some((response) => response === undefined || response === null))
    return "pending";
  if (clearsSafetyScreening(answers)) return "cleared";

  return "needs-review";
}

const NO_PERIOD_VALUE = "No, or very rarely";
const COMBINED_PILL_VALUE = "Combined pill";
const PERIMENOPAUSE_VALUES: ReadonlySet<OnboardingAnswer | undefined> = new Set(
  ["Yes, perimenopause", "Yes, menopause"],
);

export function cycleModeOf(
  answers: OnboardingAnswersByForm,
  gender: ClientGender,
): CycleMode | null {
  if (gender === "male") return "general";

  const cycle = answers["cycle-context"];
  if (Object.keys(cycle).length === 0) return null;

  const isGeneral =
    cycle.cycleRegularity === NO_PERIOD_VALUE ||
    cycle.hormonalContraception === COMBINED_PILL_VALUE ||
    PERIMENOPAUSE_VALUES.has(cycle.perimenopauseOrMenopause);

  return isGeneral ? "general" : "adapted";
}

const MIGRAINE_CONTRACEPTION_SIGNAL = {
  symptomsKey: "recurringSymptoms",
  symptomValue: "Migraines",
  contraceptionKey: "hormonalContraception",
  contraceptionValue: "Combined pill",
};

export function hasMigraineContraceptionSignal(
  answers: OnboardingAnswersByForm,
): boolean {
  const cycle = answers["cycle-context"];
  const symptoms = cycle[MIGRAINE_CONTRACEPTION_SIGNAL.symptomsKey];
  const contraception = cycle[MIGRAINE_CONTRACEPTION_SIGNAL.contraceptionKey];

  if (!Array.isArray(symptoms) || contraception === undefined) return false;

  return (
    symptoms.includes(MIGRAINE_CONTRACEPTION_SIGNAL.symptomValue) &&
    contraception === MIGRAINE_CONTRACEPTION_SIGNAL.contraceptionValue
  );
}

export function isPregnancyFlagged(answers: OnboardingAnswersByForm): boolean {
  const { pregnant, postpartum } = reportedHealthFlags(answers);

  return pregnant || postpartum;
}

export function flaggedAnswerIds(
  answers: OnboardingAnswersByForm,
): OnboardingQuestionId[] {
  const safety = answers["safety-screening"];
  const flagged: OnboardingQuestionId[] = PARQ_QUESTION_IDS.filter(
    (fieldId) => safety[fieldId] === "Yes",
  ).map((fieldId) => ({ formId: "safety-screening", fieldId }));

  if (isPregnancyFlagged(answers))
    flagged.push({ formId: "cycle-context", fieldId: "lifeStage" });
  if (hasMigraineContraceptionSignal(answers))
    flagged.push({ formId: "cycle-context", fieldId: "recurringSymptoms" });

  return flagged;
}
