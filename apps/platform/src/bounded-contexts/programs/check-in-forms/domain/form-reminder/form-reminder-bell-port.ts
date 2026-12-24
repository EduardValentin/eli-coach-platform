export interface FormReminderBellPort {
  formStillDue(item: {
    clientId: string;
    lastFormId: string | null;
    at: Date;
  }): Promise<void>;
}
