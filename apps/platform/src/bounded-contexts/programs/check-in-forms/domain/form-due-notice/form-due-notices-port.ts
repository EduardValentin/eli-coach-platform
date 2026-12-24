import type { EmailFailure, FormDueNotice } from "./form-due-notice";

export interface FormDueNoticesPort {
  /** Saves her notice unless one is saved for the same client and last form. */
  save(
    notice: Pick<FormDueNotice, "clientId" | "lastFormId" | "noticedAt">,
  ): Promise<"saved" | "already-saved">;
  /** Waiting notices never tried, or last tried by then, oldest first. */
  listWaiting(query: { lastAttemptUntil: Date }): Promise<FormDueNotice[]>;
  /** Counts an attempt for one caller only, if the notice still waits for it. */
  claimAttempt(claim: {
    noticeId: string;
    lastAttemptUntil: Date;
    at: Date;
  }): Promise<"claimed" | "taken">;
  /** Holds even for a notice closed while its email was on the way. */
  recordSent(noticeId: string): Promise<void>;
  /** The notice stays waiting. */
  recordAttemptFailure(outcome: {
    noticeId: string;
    failure: EmailFailure;
  }): Promise<void>;
  /** Changes a waiting notice only. */
  close(outcome: {
    noticeId: string;
    status: "failed" | "not-needed";
  }): Promise<void>;
}
