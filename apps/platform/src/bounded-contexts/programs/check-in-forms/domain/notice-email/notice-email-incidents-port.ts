import type { EmailFailure } from "./notice-email";

export interface NoticeEmailIncidentsPort {
  emailAttemptFailed(incident: {
    clientId: string;
    id: string;
    failure: EmailFailure;
    cause?: unknown;
  }): void;
  emailGivenUp(incident: {
    clientId: string;
    id: string;
    attempts: number;
  }): void;
}
