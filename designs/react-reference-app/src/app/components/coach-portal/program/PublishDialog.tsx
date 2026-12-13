import { useId, useLayoutEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import type { ProgramVersion } from '../../../domain/program';
import type { BlockingCode, RuleFinding, WarningCode } from '../../../domain/programRules';
import { ResponsiveSheetDialog, SheetDialogActions, SheetDialogBody, SheetDialogFooter, SheetDialogHeader } from '../../ResponsiveSheetDialog';
import { Alert, AlertAction } from '../../ui/alert';
import { Button } from '../../ui/button';
import { AnnouncementRegion, useAnnouncement } from './editorAnnouncer';
import { ProgramFindings, type FindingTarget, type PlaceRepair } from './ProgramFindings';
import type { DraftSaving } from './useAutosavedDraft';
import type { PublishResult } from './useEditorState';

type PublishDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  version: ProgramVersion;
  problems: readonly RuleFinding<BlockingCode>[];
  warnings: readonly RuleFinding<WarningCode>[];
  saving: DraftSaving;
  onPublish: () => Promise<PublishResult>;
  onOpenFinding: (target: FindingTarget) => void;
  place: PlaceRepair;
  returnFocusTo: RefObject<HTMLElement | null>;
};

type Attempt = { kind: 'none' } | { kind: 'publishing' } | { kind: 'failed' } | { kind: 'refused'; refusals: readonly RuleFinding<BlockingCode>[] };

type PublishFormProps = Omit<PublishDialogProps, 'open' | 'returnFocusTo'> & {
  attempt: Attempt;
  onAttempt: (attempt: Attempt) => void;
  keepEditing: RefObject<HTMLButtonElement>;
};

const NO_ATTEMPT: Attempt = { kind: 'none' };
const PUBLISH_DESCRIPTION = 'The client sees this version as soon as you publish it.';
const NOT_PUBLISHED_MESSAGE = 'Publishing didn’t go through. Your draft is unchanged, so try again.';
const NOT_SAVED_MESSAGE = 'A connection or server problem is stopping your latest changes from saving, so this version can’t be published yet. Saving keeps trying.';

function refusalsOf(attempt: Attempt, problems: readonly RuleFinding<BlockingCode>[]): readonly RuleFinding<BlockingCode>[] {
  return attempt.kind === 'refused' ? attempt.refusals : problems;
}

/** Once her changes are saved this alert goes; focus inside it would be lost with it, so it moves to "Keep editing" first. */
function NotSavedAlert({ saving, keepEditing }: { saving: DraftSaving; keepEditing: RefObject<HTMLButtonElement> }) {
  const id = useId();
  useLayoutEffect(
    () => () => {
      if (document.getElementById(id)?.contains(document.activeElement)) keepEditing.current?.focus();
    },
    [id, keepEditing],
  );
  return (
    <Alert
      id={id}
      data-parity="publish-not-saved"
      action={
        <AlertAction aria-disabled={saving.retrying || undefined} onClick={saving.retrying ? undefined : saving.retryNow} className="aria-disabled:opacity-100">
          {saving.retrying ? 'Trying again…' : 'Try again now'}
        </AlertAction>
      }
    >
      {NOT_SAVED_MESSAGE}
    </Alert>
  );
}

function pendingLabel(attempt: Attempt, saving: DraftSaving): string | null {
  if (saving.state === 'saving') return 'Saving…';
  return attempt.kind === 'publishing' ? 'Publishing…' : null;
}

function PublishForm({ onOpenChange, version, problems, warnings, saving, onPublish, onOpenFinding, place, attempt, onAttempt, keepEditing }: PublishFormProps) {
  const refusals = refusalsOf(attempt, problems);
  const refusing = refusals.length > 0;
  const notSaved = saving.failing;
  // Refusals win (owner, 4 December 2026): while one is listed the button reads Publish, unavailable, whatever the saving state.
  const pending = refusing || notSaved ? null : pendingLabel(attempt, saving);
  const hasBody = refusing || notSaved || attempt.kind === 'failed' || warnings.length > 0;
  const hasFindings = refusing || warnings.length > 0;
  const restoreAnnouncement = useAnnouncement();

  async function submit(event: FormEvent) {
    event.preventDefault();
    onAttempt({ kind: 'publishing' });
    const result = await onPublish();
    if (result.kind === 'failed') onAttempt({ kind: 'failed' });
    else if (result.kind === 'refused') onAttempt({ kind: 'refused', refusals: result.refusals });
    else onAttempt(NO_ATTEMPT);
  }

  function openFinding(target: FindingTarget) {
    onOpenChange(false);
    onOpenFinding(target);
  }

  function restore() {
    place.onRestore();
    onAttempt(NO_ATTEMPT);
    keepEditing.current?.focus();
    restoreAnnouncement.announce('Started blocks restored');
  }

  return (
    <form noValidate onSubmit={event => void submit(event)} className="flex min-h-0 flex-1 flex-col">
      <AnnouncementRegion message={restoreAnnouncement.message} />
      {hasBody && (
        <SheetDialogBody>
          <div className="grid gap-6">
            {attempt.kind === 'failed' && <Alert data-parity="publish-failed">{NOT_PUBLISHED_MESSAGE}</Alert>}
            {attempt.kind === 'refused' && <Alert data-parity="publish-refused">{`Version ${version.number} wasn’t published. Your draft is unchanged.`}</Alert>}
            {notSaved && <NotSavedAlert saving={saving} keepEditing={keepEditing} />}
            {hasFindings && <ProgramFindings problems={refusals} warnings={warnings} place={{ ...place, onRestore: restore }} restoreLayout="content-from-sm" onOpen={openFinding} />}
          </div>
        </SheetDialogBody>
      )}
      <SheetDialogFooter>
        <SheetDialogActions>
          <Button type="submit" disabled={refusing || notSaved || pending !== null} aria-busy={pending ? true : undefined}>
            {pending ?? (!refusing && warnings.length > 0 ? 'Publish anyway' : 'Publish')}
          </Button>
          <Button ref={keepEditing} type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Keep editing
          </Button>
        </SheetDialogActions>
      </SheetDialogFooter>
    </form>
  );
}

export function PublishDialog({ open, returnFocusTo, ...form }: PublishDialogProps) {
  const [attempt, setAttempt] = useState<Attempt>(NO_ATTEMPT);
  const [shownOpen, setShownOpen] = useState(open);
  if (shownOpen !== open) {
    setShownOpen(open);
    if (open) setAttempt(NO_ATTEMPT);
  }
  const title = `Publish version ${form.version.number}`;
  const description = refusalsOf(attempt, form.problems).length > 0 ? undefined : PUBLISH_DESCRIPTION;
  const keepEditing = useRef<HTMLButtonElement>(null);
  return (
    <ResponsiveSheetDialog open={open} onOpenChange={form.onOpenChange} title={title} description={description} initialFocus={keepEditing} returnFocusTo={returnFocusTo}>
      <SheetDialogHeader title={title} description={description} />
      {open && <PublishForm {...form} attempt={attempt} onAttempt={setAttempt} keepEditing={keepEditing} />}
    </ResponsiveSheetDialog>
  );
}
