import type { EmailFailure } from "./form-due-notice";

export interface FormDueNoticeIncidentsPort {
  noticeNotSaved(incident: { clientId: string; cause: unknown }): void;
  emailAttemptFailed(incident: {
    clientId: string;
    noticeId: string;
    failure: EmailFailure;
    cause?: unknown;
  }): void;
  emailGivenUp(incident: {
    clientId: string;
    noticeId: string;
    attempts: number;
  }): void;
}
