import type { FormSentNotice } from "./form-sent-notice";

export interface FormSentBellPort {
  record(notice: FormSentNotice): Promise<void>;
}
