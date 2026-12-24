import type { EmailFailure, NoticeEmail } from "./notice-email";

export interface NoticeEmailsPort<E extends NoticeEmail> {
  /** Waiting emails never tried, or last tried by then, oldest first. */
  listWaiting(query: { lastAttemptUntil: Date }): Promise<E[]>;
  /** Counts an attempt for one caller only, if the email still waits for it. */
  claimAttempt(claim: {
    id: string;
    lastAttemptUntil: Date;
    at: Date;
  }): Promise<"claimed" | "taken">;
  /** Holds even for an email closed while it was on the way. */
  recordSent(id: string): Promise<void>;
  /** The email stays waiting. */
  recordAttemptFailure(outcome: {
    id: string;
    failure: EmailFailure;
  }): Promise<void>;
  /** Changes a waiting email only. */
  close(outcome: {
    id: string;
    status: "failed" | "not-needed";
  }): Promise<void>;
}
