export interface FormDueNoticeIncidentsPort {
  noticeNotSaved(incident: { clientId: string; cause: unknown }): void;
}
