import type { CheckInFormDraft } from "./check-in-form-answers";

export const UNFINISHED_FORM_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

export const EMPTY_CHECK_IN_FORM_DRAFT: CheckInFormDraft = {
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

type UnfinishedCheckInFormSnapshot = {
  clientId: string;
  sendId: string;
  answers: CheckInFormDraft;
  changedAt: Date;
};

export class UnfinishedCheckInForm {
  private constructor(
    private readonly snapshot: UnfinishedCheckInFormSnapshot,
  ) {}

  /** Drops pain where/when unless pain is true, and strips NUL characters from every text. */
  static kept(keeping: UnfinishedCheckInFormSnapshot): UnfinishedCheckInForm {
    const { answers } = keeping;
    const painful = answers.pain === true;

    return new UnfinishedCheckInForm({
      ...keeping,
      answers: {
        ...answers,
        wentWell: UnfinishedCheckInForm.storableText(answers.wentWell),
        wasHard: UnfinishedCheckInForm.storableText(answers.wasHard),
        painWhere: painful
          ? UnfinishedCheckInForm.storableText(answers.painWhere)
          : "",
        painWhen: painful
          ? UnfinishedCheckInForm.storableText(answers.painWhen)
          : "",
        nutritionComment: UnfinishedCheckInForm.storableText(
          answers.nutritionComment,
        ),
        anythingElse: UnfinishedCheckInForm.storableText(answers.anythingElse),
      },
    });
  }

  /** An unfinished form with no answers yet, made by a first file. */
  static started(
    starting: Omit<UnfinishedCheckInFormSnapshot, "answers">,
  ): UnfinishedCheckInForm {
    return new UnfinishedCheckInForm({
      ...starting,
      answers: EMPTY_CHECK_IN_FORM_DRAFT,
    });
  }

  static reconstitute(
    snapshot: UnfinishedCheckInFormSnapshot,
  ): UnfinishedCheckInForm {
    return new UnfinishedCheckInForm(snapshot);
  }

  static expiryCutoffAt(now: Date): Date {
    return new Date(now.getTime() - UNFINISHED_FORM_LIFETIME_MS);
  }

  // Postgres refuses a NUL character and an unpaired surrogate in text and in jsonb.
  private static storableText(text: string): string {
    return text.replaceAll("\u0000", "").replace(/\p{Cs}/gu, "\uFFFD");
  }

  isGoneAt(now: Date): boolean {
    return (
      now.getTime() - this.snapshot.changedAt.getTime() >=
      UNFINISHED_FORM_LIFETIME_MS
    );
  }

  isUnder(sendId: string): boolean {
    return this.snapshot.sendId === sendId;
  }

  toSnapshot(): UnfinishedCheckInFormSnapshot {
    return { ...this.snapshot, answers: { ...this.snapshot.answers } };
  }
}
