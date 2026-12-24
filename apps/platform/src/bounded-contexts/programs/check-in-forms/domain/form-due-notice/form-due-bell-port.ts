export interface FormDueBellPort {
  formDue(item: {
    clientId: string;
    lastFormId: string | null;
    at: Date;
  }): Promise<void>;
}
