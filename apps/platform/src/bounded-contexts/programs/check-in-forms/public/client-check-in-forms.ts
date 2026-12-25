import type {
  SentCheckInFormRowView,
  SentCheckInFormView,
} from "./own-sent-check-in-forms";

/** Days are ISO calendar days, counted in the client's zone. */
export type FormExpectationView =
  | { status: "nothing-due" }
  | { status: "awaiting-program" }
  | { status: "first-due-on"; day: string }
  | { status: "due-since"; day: string };

export type CheckInFormMarks = {
  isNew: boolean;
  reportsPain: boolean;
};

export type CoachSentCheckInFormRowView = SentCheckInFormRowView &
  CheckInFormMarks;

export type ClientCheckInFormsView = {
  forms: CoachSentCheckInFormRowView[];
  expectation: FormExpectationView;
};

export type ClientLatestCheckInFormView =
  | { state: "none-sent" }
  | ({ state: "form"; formId: string } & SentCheckInFormView);

export type ClientSentCheckInFormView =
  { state: "not-found" } | ({ state: "form" } & SentCheckInFormView);
