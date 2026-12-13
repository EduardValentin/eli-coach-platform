import {
  useCalendarDayTimeZone,
  useSaveFetcher,
  type SaveOutcome,
} from "~/shared/design-system/lib";
import {
  ResponsiveSheetDialog,
  SheetDialogActions,
  SheetDialogBody,
  SheetDialogFooter,
  SheetDialogHeader,
} from "~/shared/design-system/layout";
import { Alert, AlertAction, Button } from "~/shared/design-system/primitives";
import { toast } from "~/shared/design-system/toast";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import { useNavigate } from "react-router";

import { programPublicationPath } from "~/bounded-contexts/programs/training-programs/public/paths";
import type { Block } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  publishAnswerReaders,
  type ProgramPublicationRefusal,
  type PublishProblems,
} from "~/bounded-contexts/programs/training-programs/public/program-publication";

import { calendarDayOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import {
  DraftFindings,
  type FindingTarget,
  type ListedFindings,
} from "./draft-findings";
import type { ClientGender, ListedRefusal } from "./publish-refusal-list";
import type { DraftSaving } from "./use-autosaved-draft";

type DraftToPublish = {
  clientId: string;
  gender: ClientGender;
  versionNumber: number;
  blocks: readonly Block[];
};

type PublishDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draft: DraftToPublish;
  findings: ListedFindings;
  saving: DraftSaving;
  onOpenFinding: (target: FindingTarget) => void;
  returnFocusTo: RefObject<HTMLElement | null>;
};

type Attempt =
  | { kind: "none" }
  | { kind: "failed" }
  | { kind: "refused"; refusals: readonly ListedRefusal[] };

const NO_ATTEMPT: Attempt = { kind: "none" };
const PUBLISH_DESCRIPTION =
  "The client sees this version as soon as you publish it.";
const NOT_PUBLISHED_MESSAGE =
  "Publishing didn’t go through. Your draft is unchanged, so try again.";
const NOT_SAVED_MESSAGE =
  "A connection or server problem is stopping your latest changes from saving, so this version can’t be published yet. Saving keeps trying.";

function listedRefusalsOf(
  refusal: ProgramPublicationRefusal,
  timeZone: string,
): ListedRefusal[] {
  switch (refusal.code) {
    case "start-date-not-reached":
      return [
        {
          code: refusal.code,
          opensOn: calendarDayOf(refusal.opensAt, timeZone),
        },
      ];
    // Not listed until the dialog can name a draft that would move her.
    case "started-block-missing":
    case "started-block-out-of-place":
    case "ended-block-length-changed":
    case "block-shorter-than-weeks-run":
      return [];
    default:
      return [refusal];
  }
}

// Once her changes are saved this alert goes; focus inside it would be lost
// with it, so it moves to "Keep editing" first.
function NotSavedAlert({
  saving,
  keepEditing,
}: {
  saving: DraftSaving;
  keepEditing: RefObject<HTMLButtonElement | null>;
}) {
  const id = useId();

  useLayoutEffect(
    () => () => {
      if (document.getElementById(id)?.contains(document.activeElement)) {
        keepEditing.current?.focus();
      }
    },
    [id, keepEditing],
  );

  return (
    <Alert
      action={
        <AlertAction
          aria-disabled={saving.retrying || undefined}
          className="aria-disabled:opacity-100"
          onClick={saving.retrying ? undefined : saving.retryNow}
        >
          {saving.retrying ? "Trying again…" : "Try again now"}
        </AlertAction>
      }
      data-parity="publish-not-saved"
      id={id}
    >
      {NOT_SAVED_MESSAGE}
    </Alert>
  );
}

type PublishFormProps = ListedFindings &
  Pick<
    PublishDialogProps,
    "onOpenChange" | "draft" | "saving" | "onOpenFinding"
  > & {
    attempt: Attempt;
    publishing: boolean;
    onPublish: () => void;
    keepEditing: RefObject<HTMLButtonElement | null>;
  };

function publishLabel({
  refusals,
  warnings,
}: Pick<PublishFormProps, "refusals" | "warnings">): string {
  return refusals.length === 0 && warnings.length > 0
    ? "Publish anyway"
    : "Publish";
}

function PublishForm({
  onOpenChange,
  draft,
  saving,
  onOpenFinding,
  attempt,
  refusals,
  warnings,
  publishing,
  onPublish,
  keepEditing,
}: PublishFormProps) {
  const refusing = refusals.length > 0;
  const listing = refusing || warnings.length > 0;
  const notSaved = saving.failing;
  // Refusals win (owner, 4 December 2026): while one is listed the button
  // reads Publish, unavailable, whatever the saving state.
  const waitingOn: Waiting =
    saving.state === "saving" ? "saving" : publishing ? "publishing" : "idle";
  const pendingLabel = refusing || notSaved ? null : PENDING_LABELS[waitingOn];

  function submit(event: FormEvent) {
    event.preventDefault();
    onPublish();
  }

  function openFinding(target: FindingTarget) {
    onOpenChange(false);
    onOpenFinding(target);
  }

  return (
    <form className="flex min-h-0 flex-1 flex-col" noValidate onSubmit={submit}>
      {(listing || notSaved || attempt.kind === "failed") && (
        <SheetDialogBody>
          <div className="grid gap-6">
            {attempt.kind === "failed" && (
              <Alert data-parity="publish-failed">
                {NOT_PUBLISHED_MESSAGE}
              </Alert>
            )}
            {attempt.kind === "refused" && (
              <Alert data-parity="publish-refused">
                {`Version ${draft.versionNumber} wasn’t published. Your draft is unchanged.`}
              </Alert>
            )}
            {notSaved && (
              <NotSavedAlert keepEditing={keepEditing} saving={saving} />
            )}
            {listing && (
              <DraftFindings
                blocks={draft.blocks}
                gender={draft.gender}
                onOpen={openFinding}
                refusals={refusals}
                warnings={warnings}
              />
            )}
          </div>
        </SheetDialogBody>
      )}
      <SheetDialogFooter>
        <SheetDialogActions>
          <Button
            aria-busy={pendingLabel ? true : undefined}
            disabled={refusing || notSaved || pendingLabel !== null}
            size="sm"
            type="submit"
          >
            {pendingLabel ?? publishLabel({ refusals, warnings })}
          </Button>
          <Button
            onClick={() => onOpenChange(false)}
            ref={keepEditing}
            size="sm"
            type="button"
            variant="ghost"
          >
            Keep editing
          </Button>
        </SheetDialogActions>
      </SheetDialogFooter>
    </form>
  );
}

type Waiting = "idle" | "saving" | "publishing";

const PENDING_LABELS: Record<Waiting, string | null> = {
  idle: null,
  saving: "Saving…",
  publishing: "Publishing…",
};

export function PublishDialog({
  open,
  onOpenChange,
  draft,
  findings,
  saving,
  onOpenFinding,
  returnFocusTo,
}: PublishDialogProps) {
  const navigate = useNavigate();
  const timeZone = useCalendarDayTimeZone();
  const keepEditing = useRef<HTMLButtonElement>(null);
  const [attempt, setAttempt] = useState<Attempt>(NO_ATTEMPT);
  const [shownOpen, setShownOpen] = useState(open);
  if (shownOpen !== open) {
    setShownOpen(open);
    if (open) setAttempt(NO_ATTEMPT);
  }

  const settle = (outcome: SaveOutcome<PublishProblems>) => {
    if (outcome.status === "saved") {
      saving.stopSaving();
      toast.success(`Version ${draft.versionNumber} published`);
      void navigate(outcome.redirectTo);
      return;
    }
    if (outcome.status === "failed") {
      setAttempt({ kind: "failed" });
      return;
    }
    if (outcome.problems.kind === "changed-elsewhere") {
      saving.markChangedElsewhere();
      return;
    }
    setAttempt({
      kind: "refused",
      refusals: outcome.problems.refusals.flatMap((refusal) =>
        listedRefusalsOf(refusal, timeZone),
      ),
    });
  };

  const { save, saving: publishing } = useSaveFetcher({
    target: { action: programPublicationPath(draft.clientId), method: "post" },
    ...publishAnswerReaders,
    onSettled: settle,
  });

  function publish() {
    setAttempt(NO_ATTEMPT);
    save({ updatedAt: saving.storedUpdatedAt(), timeZone });
  }

  const title = `Publish version ${draft.versionNumber}`;
  const refusals =
    attempt.kind === "refused" ? attempt.refusals : findings.refusals;
  const description = refusals.length > 0 ? undefined : PUBLISH_DESCRIPTION;

  return (
    <ResponsiveSheetDialog
      description={description}
      initialFocus={keepEditing}
      onOpenChange={onOpenChange}
      open={open}
      returnFocusTo={returnFocusTo}
      title={title}
    >
      <SheetDialogHeader description={description} title={title} />
      {open && (
        <PublishForm
          attempt={attempt}
          draft={draft}
          keepEditing={keepEditing}
          onOpenChange={onOpenChange}
          onOpenFinding={onOpenFinding}
          onPublish={publish}
          publishing={publishing}
          refusals={refusals}
          saving={saving}
          warnings={findings.warnings}
        />
      )}
    </ResponsiveSheetDialog>
  );
}
