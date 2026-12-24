export interface FormReminderIncidentsPort {
  reminderNotSaved(incident: { clientId: string; cause: unknown }): void;
}
