import type { SentForm } from "../check-in-form";

export type EmailStatus = "waiting" | "sent" | "failed" | "not-needed";

export type EmailFailure =
  "rejected" | "unconfirmed" | "timed-out" | "no-contact" | "threw";

/** What the send pass needs of a saved notice or reminder. */
export type NoticeEmail = {
  id: string;
  clientId: string;
  lastFormId: string | null;
  emailAttempts: number;
  emailFirstAttemptAt: Date | null;
};

export const FIRST_NOTICE_HOUR = 8;

/** The form a due form comes after; with her client id it names that due form. */
export function lastFormOf(sentForms: readonly SentForm[]): SentForm | null {
  return sentForms.reduce<SentForm | null>(
    (last, form) => (last === null || wasSentAfter(form, last) ? form : last),
    null,
  );
}

function wasSentAfter(form: SentForm, other: SentForm): boolean {
  const elapsedMs = form.sentAt.getTime() - other.sentAt.getTime();

  return elapsedMs === 0 ? form.id > other.id : elapsedMs > 0;
}
