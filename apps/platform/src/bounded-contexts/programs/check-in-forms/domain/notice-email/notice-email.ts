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
