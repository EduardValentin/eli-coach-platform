import type { CheckInForm } from "./check-in-form";
import type { CheckInFormAnswersSnapshot } from "./check-in-form-answers";
import type {
  AddedAttachment,
  CheckInFormAttachment,
} from "./check-in-form-attachment";

export type SentCheckInFormReading =
  | { status: "not-found" }
  | {
      status: "form";
      sentAt: Date;
      answers: CheckInFormAnswersSnapshot;
      attachments: AddedAttachment[];
    };

export function sentFormReadingOf(
  form: CheckInForm,
  attachments: readonly CheckInFormAttachment[],
): SentCheckInFormReading {
  const { sentAt, answers } = form.toSnapshot();

  return {
    status: "form",
    sentAt,
    answers,
    attachments: attachments.map((attachment) => attachment.asAdded()),
  };
}
