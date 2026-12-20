import type { CheckInForm, SentFormMoment } from "./check-in-form";
import type { SentForm } from "./form-turn";

export interface CheckInFormsPort {
  listSent(clientId: string): Promise<SentForm[]>;
  /** The same list, holding her sends apart until the unit of work ends. */
  listSentLocked(clientId: string): Promise<SentForm[]>;
  /** Her sent forms, newest first. */
  listSentMomentsOf(clientId: string): Promise<SentFormMoment[]>;
  findById(formId: string): Promise<CheckInForm | null>;
  add(checkInForm: CheckInForm): Promise<void>;
}
