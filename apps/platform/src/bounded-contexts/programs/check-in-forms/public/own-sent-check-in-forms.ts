import type {
  AddedAttachment,
  CheckInFormAnswersSnapshot,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";

export type SentCheckInFormRowView = { id: string; sentAt: string };

export type OwnSentCheckInFormsView = { forms: SentCheckInFormRowView[] };

type SentCheckInFormAnswersView = CheckInFormAnswersSnapshot;

export type SentCheckInFormFileView = AddedAttachment;

export type OwnSentCheckInFormView =
  | { state: "not-found" }
  | {
      state: "form";
      sentAt: string;
      answers: SentCheckInFormAnswersView;
      files: SentCheckInFormFileView[];
    };
