import { useId, useRef } from "react";

import { cn } from "~/shared/design-system/lib";
import { Alert, AlertAction } from "~/shared/design-system/primitives";

import {
  CoachSentFormReading,
  useCoachSentMoment,
} from "~/bounded-contexts/programs/check-in-forms/ui/shared/coach-sent-form/coach-sent-form-reading";
import {
  SidePanelFrame,
  SidePanelTitle,
  type SidePanelPresentation,
} from "~/bounded-contexts/programs/training-programs/ui/shared/side-panel/side-panel-frame";
import type { VisitorGender } from "~/bounded-contexts/scheduling/public/visitor";
import { subjectPronoun } from "~/bounded-contexts/scheduling/assessment-calls/ui/shared/visitor-profile-display";

import type { LatestFormReading } from "./use-latest-form-panel";

export const LATEST_FORM_PANEL_TITLE = "Latest check-in form";

type SubjectPronoun = ReturnType<typeof subjectPronoun>;

const COPY = {
  loading: "Loading the check-in form…",
  failed: "The check-in form could not be loaded.",
  retry: "Try again",
  noneSent: ({ capitalised, hasVerb }: SubjectPronoun) =>
    `${capitalised} ${hasVerb} not sent a check-in form yet.`,
} as const;

type PanelClient = {
  clientId: string;
  firstName: string;
  gender: VisitorGender;
};

type LatestFormPanelProps = {
  client: PanelClient;
  presentation: SidePanelPresentation;
  reading: LatestFormReading;
  onClose: () => void;
  onRetry: () => void;
};

function SentMoment({ sentAt }: { sentAt: string }) {
  return (
    <p className="text-sm text-text-secondary">{useCoachSentMoment(sentAt)}</p>
  );
}

type ReadingContentProps = Pick<
  LatestFormPanelProps,
  "client" | "reading" | "onRetry"
>;

function ReadingContent({ client, reading, onRetry }: ReadingContentProps) {
  if (reading === "loading") {
    return (
      <p
        className="py-12 text-center text-sm text-text-secondary"
        role="status"
      >
        {COPY.loading}
      </p>
    );
  }
  if (reading === "failed") {
    return (
      <Alert action={<AlertAction onClick={onRetry}>{COPY.retry}</AlertAction>}>
        {COPY.failed}
      </Alert>
    );
  }
  if (reading.state === "none-sent") {
    return (
      <p className="px-1 py-4 text-sm text-text-secondary" role="status">
        {COPY.noneSent(subjectPronoun(client.gender))}
      </p>
    );
  }

  return (
    <CoachSentFormReading client={client} form={reading} presentation="panel" />
  );
}

export function LatestFormPanel({
  client,
  presentation,
  reading,
  onClose,
  onRetry,
}: LatestFormPanelProps) {
  const headingId = useId();
  const body = useRef<HTMLDivElement>(null);

  function focusBody(event: Event) {
    event.preventDefault();
    body.current?.focus();
  }

  // The loading line replaces the alert and its button, which held focus.
  function retry() {
    body.current?.focus();
    onRetry();
  }

  return (
    <SidePanelFrame
      headingId={headingId}
      onClose={onClose}
      onDrawerOpenAutoFocus={focusBody}
      presentation={presentation}
    >
      <div
        className={cn(
          "grid grid-cols-[minmax(0,1fr)] border-b border-border-subtle p-4",
          { "gap-1": presentation === "pane" },
        )}
      >
        <SidePanelTitle headingId={headingId} presentation={presentation}>
          {LATEST_FORM_PANEL_TITLE}
        </SidePanelTitle>
        {typeof reading === "object" && reading.state === "form" && (
          <SentMoment sentAt={reading.sentAt} />
        )}
      </div>
      <div
        aria-label={LATEST_FORM_PANEL_TITLE}
        className="@container min-h-0 flex-1 overflow-y-auto bg-surface-page p-3"
        data-focus-inset
        ref={body}
        role="group"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the form scrolls inside the panel, so the keyboard needs a stop there to scroll it
        tabIndex={0}
      >
        <ReadingContent client={client} onRetry={retry} reading={reading} />
      </div>
    </SidePanelFrame>
  );
}
