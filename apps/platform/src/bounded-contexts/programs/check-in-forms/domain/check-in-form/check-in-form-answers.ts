export const CHECK_IN_FORM_FIELDS = [
  "overallFeeling",
  "energy",
  "sleep",
  "sessionsDone",
  "wentWell",
  "wasHard",
  "pain",
  "painWhere",
  "painWhen",
  "nutritionEase",
  "nutritionComment",
  "anythingElse",
] as const;
export type CheckInFormField = (typeof CHECK_IN_FORM_FIELDS)[number];

export type CheckInFormDraft = {
  overallFeeling: number | null;
  energy: number | null;
  sleep: number | null;
  sessionsDone: number | null;
  wentWell: string;
  wasHard: string;
  pain: boolean | null;
  painWhere: string;
  painWhen: string;
  nutritionEase: number | null;
  nutritionComment: string;
  anythingElse: string;
};

export type CheckInFormProblem = { field: CheckInFormField; message: string };

export type CheckInFormAnswersSnapshot = {
  overallFeeling: number;
  energy: number;
  sleep: number;
  sessionsDone: number;
  wentWell: string;
  wasHard: string;
  pain: boolean;
  painWhere: string | null;
  painWhen: string | null;
  nutritionEase: number;
  nutritionComment: string | null;
  anythingElse: string | null;
};

type WholeNumberRange = { min: number; max: number; message: string };

const RATING: WholeNumberRange = {
  min: 1,
  max: 5,
  message: "Choose a number from 1 to 5.",
};
const SESSIONS: WholeNumberRange = {
  min: 0,
  max: 99,
  message: "Enter a whole number from 0 to 99.",
};
const LONG_TEXT = {
  maxLength: 2000,
  message: "Use 2,000 characters or fewer.",
};
const SHORT_TEXT = { maxLength: 500, message: "Use 500 characters or fewer." };
const MISSING_TEXT = "Write a few words.";
const MISSING_PAIN = "Choose yes or no.";
const UNREADABLE_TEXT = "Remove the unreadable character from this answer.";

function numberProblem(
  value: number | null,
  range: WholeNumberRange,
): string | null {
  const fits =
    value !== null &&
    Number.isInteger(value) &&
    value >= range.min &&
    value <= range.max;

  return fits ? null : range.message;
}

function textProblem(
  text: string,
  limit: { maxLength: number; message: string },
  rule: { required: "yes" | "no" },
): string | null {
  if (text.includes("\u0000")) return UNREADABLE_TEXT;

  const trimmed = text.trim();
  if (trimmed === "") {
    return rule.required === "yes" ? MISSING_TEXT : null;
  }

  return trimmed.length > limit.maxLength ? limit.message : null;
}

function painDetailProblem(
  draft: CheckInFormDraft,
  text: string,
): string | null {
  return draft.pain === true
    ? textProblem(text, SHORT_TEXT, { required: "yes" })
    : null;
}

const PROBLEM_OF_FIELD: Record<
  CheckInFormField,
  (draft: CheckInFormDraft) => string | null
> = {
  overallFeeling: (draft) => numberProblem(draft.overallFeeling, RATING),
  energy: (draft) => numberProblem(draft.energy, RATING),
  sleep: (draft) => numberProblem(draft.sleep, RATING),
  sessionsDone: (draft) => numberProblem(draft.sessionsDone, SESSIONS),
  wentWell: (draft) =>
    textProblem(draft.wentWell, LONG_TEXT, { required: "yes" }),
  wasHard: (draft) =>
    textProblem(draft.wasHard, LONG_TEXT, { required: "yes" }),
  pain: (draft) => (draft.pain === null ? MISSING_PAIN : null),
  painWhere: (draft) => painDetailProblem(draft, draft.painWhere),
  painWhen: (draft) => painDetailProblem(draft, draft.painWhen),
  nutritionEase: (draft) => numberProblem(draft.nutritionEase, RATING),
  nutritionComment: (draft) =>
    textProblem(draft.nutritionComment, LONG_TEXT, { required: "no" }),
  anythingElse: (draft) =>
    textProblem(draft.anythingElse, LONG_TEXT, { required: "no" }),
};

function storedText(text: string): string | null {
  const trimmed = text.trim();

  return trimmed === "" ? null : trimmed;
}

function withoutNegativeZero(value: number | null): number {
  return (value ?? 0) + 0;
}

export class CheckInFormAnswers {
  private constructor(private readonly snapshot: CheckInFormAnswersSnapshot) {}

  static from(
    draft: CheckInFormDraft,
  ):
    | { status: "valid"; answers: CheckInFormAnswers }
    | { status: "invalid"; problems: CheckInFormProblem[] } {
    const problems = CHECK_IN_FORM_FIELDS.flatMap((field) => {
      const message = CheckInFormAnswers.problemOf(field, draft);

      return message === null ? [] : [{ field, message }];
    });
    if (problems.length > 0) {
      return { status: "invalid", problems };
    }

    return {
      status: "valid",
      answers: new CheckInFormAnswers(snapshotOf(draft)),
    };
  }

  static problemOf(
    field: CheckInFormField,
    draft: CheckInFormDraft,
  ): string | null {
    return PROBLEM_OF_FIELD[field](draft);
  }

  toSnapshot(): CheckInFormAnswersSnapshot {
    return { ...this.snapshot };
  }
}

function snapshotOf(draft: CheckInFormDraft): CheckInFormAnswersSnapshot {
  const pain = draft.pain === true;

  return {
    overallFeeling: withoutNegativeZero(draft.overallFeeling),
    energy: withoutNegativeZero(draft.energy),
    sleep: withoutNegativeZero(draft.sleep),
    sessionsDone: withoutNegativeZero(draft.sessionsDone),
    wentWell: draft.wentWell.trim(),
    wasHard: draft.wasHard.trim(),
    pain,
    painWhere: pain ? storedText(draft.painWhere) : null,
    painWhen: pain ? storedText(draft.painWhen) : null,
    nutritionEase: withoutNegativeZero(draft.nutritionEase),
    nutritionComment: storedText(draft.nutritionComment),
    anythingElse: storedText(draft.anythingElse),
  };
}
