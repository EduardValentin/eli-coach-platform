import { useState } from "react";
import { useFetcher } from "react-router";

import type { ClientLatestCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";
import { coachLatestCheckInFormPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { useReportOpening } from "~/bounded-contexts/programs/check-in-forms/ui/shared/coach-sent-form/coach-sent-form-reading";

export type LatestFormReading =
  "loading" | "failed" | ClientLatestCheckInFormView;

type ReadState = ReturnType<typeof useFetcher>["state"];

function isLatestFormView(
  answer: unknown,
): answer is ClientLatestCheckInFormView {
  return (
    typeof answer === "object" &&
    answer !== null &&
    "state" in answer &&
    (answer.state === "form" || answer.state === "none-sent")
  );
}

function readingOf(answer: unknown, readState: ReadState): LatestFormReading {
  const isUnread = answer === undefined || answer === null;
  if (readState !== "idle" || isUnread) {
    return "loading";
  }

  return isLatestFormView(answer) ? answer : "failed";
}

function shownFormIdOf(reading: LatestFormReading): string | null {
  return typeof reading === "object" && reading.state === "form"
    ? reading.formId
    : null;
}

export function useLatestFormPanel(clientId: string) {
  const { data, load, reset, state } = useFetcher<unknown>();
  const [open, setOpen] = useState(false);
  const reading = readingOf(data, state);
  // Reported here and not by the panel, which is built again when it turns
  // from a pane into a drawer without the coach opening anything.
  useReportOpening(clientId, open ? shownFormIdOf(reading) : null);

  function read() {
    void load(coachLatestCheckInFormPath(clientId));
  }

  // Her answers stay in the builder only while the coach has them open.
  function close() {
    setOpen(false);
    reset();
  }

  function toggle() {
    if (open) {
      close();

      return;
    }
    setOpen(true);
    read();
  }

  return { open, reading, toggle, close, retry: read };
}
