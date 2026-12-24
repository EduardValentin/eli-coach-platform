import type { FormSentNotice } from "./form-sent-notice";

export type FormSentEmailDelivery =
  "sent" | "rejected" | "unconfirmed" | "timed-out";

export interface FormSentEmailPort {
  /** Emails the coach about a sent form. A repeat for one form is the same email. */
  formSent(
    notice: FormSentNotice & { coachTimeZone: string },
  ): Promise<FormSentEmailDelivery>;
}
