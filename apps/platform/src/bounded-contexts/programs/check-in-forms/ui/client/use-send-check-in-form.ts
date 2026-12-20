import { useEffect, useMemo, useRef, useState } from "react";
import { useFetcher } from "react-router";

import type {
  CheckInFormDraft,
  CheckInFormProblem,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-answers";
import type { AttachmentsProblem } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-attachments";
import {
  checkInFormAlreadySentSchema,
  checkInFormProblemsSchema,
  checkInFormSentSchema,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-submission";
import type { NextSendView } from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import { CHECK_IN_FORMS_API_PATHS } from "~/bounded-contexts/programs/check-in-forms/public/paths";

export type CheckInFormSendOutcome =
  | { kind: "sent" }
  | {
      kind: "invalid";
      problems: CheckInFormProblem[];
      attachmentsProblem: AttachmentsProblem | null;
    }
  | { kind: "already-sent"; nextSend: NextSendView }
  | { kind: "failed" };

const SEND_FAILED: CheckInFormSendOutcome = { kind: "failed" };

function sendOutcomeOf(answer: unknown): CheckInFormSendOutcome {
  if (checkInFormSentSchema.safeParse(answer).success) return { kind: "sent" };

  const problems = checkInFormProblemsSchema.safeParse(answer);
  if (problems.success) {
    return {
      kind: "invalid",
      problems: problems.data.problems,
      attachmentsProblem: problems.data.attachmentsProblem,
    };
  }

  const alreadySent = checkInFormAlreadySentSchema.safeParse(answer);

  return alreadySent.success
    ? { kind: "already-sent", nextSend: alreadySent.data.nextSend }
    : SEND_FAILED;
}

export function useSendCheckInForm() {
  const { data, state, submit } = useFetcher<unknown>();
  const [sendId] = useState(() => crypto.randomUUID());
  const inFlight = useRef(false);
  const [started, setStarted] = useState(false);
  const outcome = useMemo(
    () => (data === undefined ? null : sendOutcomeOf(data)),
    [data],
  );

  useEffect(() => {
    inFlight.current = false;
  }, [data]);

  const send = (
    answers: CheckInFormDraft,
    attachmentIds: readonly string[],
  ) => {
    if (inFlight.current) return;

    inFlight.current = true;
    setStarted(true);

    void submit(
      {
        sendId,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        answers,
        attachments: [...attachmentIds],
      },
      {
        action: CHECK_IN_FORMS_API_PATHS.submissions,
        defaultShouldRevalidate: false,
        encType: "application/json",
        method: "post",
      },
    );
  };

  return { outcome, send, sending: state !== "idle", started, sendId };
}
