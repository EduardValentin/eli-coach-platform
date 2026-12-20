import type { CheckInFormAttachment } from "./check-in-form-attachment";

export interface CheckInFormAttachmentsPort {
  add(attachment: CheckInFormAttachment): Promise<void>;
  findById(attachmentId: string): Promise<CheckInFormAttachment | null>;
  /** Her unsent attachments, expired ones included, oldest first. */
  listUnsentOf(clientId: string): Promise<CheckInFormAttachment[]>;
  /** The files tied to the form, in the order she sent them. */
  listOfForm(formId: string): Promise<CheckInFormAttachment[]>;
  /** Every client's unsent attachments stored at or before the moment. */
  listUnsentStoredUntil(moment: Date): Promise<CheckInFormAttachment[]>;
  /**
   * Ties each listed attachment that is still unsent; its place is its index.
   * Answers how many it tied, so a caller can tell one was removed meanwhile.
   */
  tie(tying: {
    formId: string;
    attachmentIds: readonly string[];
  }): Promise<number>;
  removeUnsent(attachmentId: string): Promise<"removed" | "missing">;
}
