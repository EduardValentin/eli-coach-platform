import type {
  CheckInForm,
  SentFormForCoach,
  SentFormMoment,
} from "./check-in-form";
import type { SentForm } from "./form-turn";

export interface CheckInFormsPort {
  listSent(clientId: string): Promise<SentForm[]>;
  /** The same list, holding her sends apart until the unit of work ends. */
  listSentLocked(clientId: string): Promise<SentForm[]>;
  /** Her sent forms, newest first. */
  listSentMomentsOf(clientId: string): Promise<SentFormMoment[]>;
  /** Her sent forms with what marks them for the coach, newest first. */
  listSentForCoach(clientId: string): Promise<SentFormForCoach[]>;
  findById(formId: string): Promise<CheckInForm | null>;
  add(checkInForm: CheckInForm): Promise<void>;
  /** Keeps the first opening: a later one changes nothing. */
  recordCoachOpening(opening: { formId: string; at: Date }): Promise<void>;
}
