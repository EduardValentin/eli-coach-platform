import type {
  AddedAttachment,
  CheckInFormAnswersSnapshot,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";

export type SentCheckInFormRowView = { id: string; sentAt: string };

export type OwnSentCheckInFormsView = { forms: SentCheckInFormRowView[] };

export type SentCheckInFormFileView = AddedAttachment;

export type SentCheckInFormView = {
  sentAt: string;
  answers: CheckInFormAnswersSnapshot;
  files: SentCheckInFormFileView[];
};

export type OwnSentCheckInFormView =
  { state: "not-found" } | ({ state: "form" } & SentCheckInFormView);
