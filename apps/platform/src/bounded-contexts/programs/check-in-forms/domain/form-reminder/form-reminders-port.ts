import type { NoticeEmailsPort } from "../notice-email";

import type { FormReminder } from "./form-reminder";

export interface FormRemindersPort extends NoticeEmailsPort<FormReminder> {
  /** Saves the reminder unless the notice already has one. */
  save(
    reminder: Pick<FormReminder, "noticeId" | "remindedAt">,
  ): Promise<"saved" | "already-saved">;
}
