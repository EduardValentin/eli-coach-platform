import type { CheckInForm } from "./check-in-form";
import type { CheckInFormAnswersSnapshot } from "./check-in-form-answers";
import type {
  AddedAttachment,
  CheckInFormAttachment,
} from "./check-in-form-attachment";

export type FoundSentCheckInFormReading = {
  status: "form";
  sentAt: Date;
  answers: CheckInFormAnswersSnapshot;
  attachments: AddedAttachment[];
};

export type SentCheckInFormReading =
  { status: "not-found" } | FoundSentCheckInFormReading;

export function sentFormReadingOf(
  form: CheckInForm,
  attachments: readonly CheckInFormAttachment[],
): FoundSentCheckInFormReading {
  const { sentAt, answers } = form.toSnapshot();

  return {
    status: "form",
    sentAt,
    answers,
    attachments: attachments.map((attachment) => attachment.asAdded()),
  };
}
