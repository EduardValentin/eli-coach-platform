export type FormSentNoticeFailure = {
  formId: string;
  clientId: string;
  channel: "email" | "bell";
  reason:
    | "client-unreadable"
    | "time-zone-unreadable"
    | "rejected"
    | "unconfirmed"
    | "timed-out"
    | "threw";
};

export interface FormSentNoticeIncidentsPort {
  formSentNoticeFailed(failure: FormSentNoticeFailure): void;
}
