import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Printer, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { useAppState } from '../../context/AppContext';
import type { ProgramLoadOutcome } from '../../services/programLoadService';
import { requestPrint, runsAsInstalledIosApp, type PrintStart } from '../../utils/printRequest';
import { DeadEndPanel } from '../ErrorPage';
import { PortalBackLink } from '../PortalBackLink';
import { Alert, AlertAction } from '../ui/alert';
import { Button } from '../ui/button';
import { SkipLink } from '../ui/skip-link';
import { cn } from '../ui/utils';
import type { ExerciseHrefOf } from './exerciseLinks';
import { DOCUMENT_SHEET_WIDTH_CLASS, ProgramDocument } from './ProgramDocument';
import { ProgramLoadState } from './ProgramLoadState';
import type { ProgramView } from './programView';

const MAIN_ID = 'program-document';
const COLUMN_CLASS = cn('mx-auto w-full', DOCUMENT_SHEET_WIDTH_CLASS);
const PHONE_LOG_HINT = 'Your log prints with the PDF: each training day gets a page with a pink column. Fill it in by hand and photograph it for your check-in form.';

const PRINT_NOTICE = 'The print dialog didn’t open. Copy the link and open it in Safari to print. Safari may ask you to sign in.';
const COPY_LINK_LABEL = 'Copy link';
const COPIED_LABEL = 'Copied';
const LINK_COPIED_ANNOUNCEMENT = 'Link copied';
const COPY_BY_HAND_LEAD = 'Copy this address:';
const COPIED_MS = 4000;

type BackTo = { backTo: string; backLabel: string };

type MainFrame = 'paper' | 'gutter';

const MAIN_FRAME_CLASS: Record<MainFrame, string> = {
  paper: 'sheet:overflow-hidden sheet:border sheet:border-border sheet:shadow-card',
  gutter: 'px-4',
};

type DocumentPageProps = BackTo & { actions?: ReactNode; frame: MainFrame; children: ReactNode };

function DocumentPage({ backTo, backLabel, actions, frame, children }: DocumentPageProps) {
  return (
    <div data-program-page className="min-h-screen bg-surface-page pb-12">
      <SkipLink targetId={MAIN_ID} />
      <header data-parity-root="ProgramDocumentHeader" data-print-hidden className={cn(COLUMN_CLASS, 'px-4 pt-6 sheet:flex sheet:flex-wrap sheet:items-center sheet:justify-between sheet:gap-x-6')}>
        <PortalBackLink to={backTo}>{backLabel}</PortalBackLink>
        {actions}
      </header>
      <main id={MAIN_ID} tabIndex={-1} data-program-sheet={frame === 'paper' || undefined} className={cn(COLUMN_CLASS, MAIN_FRAME_CLASS[frame])}>
        {children}
      </main>
    </div>
  );
}

function useCopyLink() {
  const [copied, setCopied] = useState(false);
  const [byHand, setByHand] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      clearTimeout(copiedTimer.current);
      setCopied(false);
      setByHand(true);
      return;
    }
    setByHand(false);
    setCopied(true);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
  }

  return { copied, byHand, copy };
}

function PrintNotice() {
  const { copied, byHand, copy } = useCopyLink();
  return (
    <>
      <Alert
        className="sheet:order-last sheet:-mt-5 sheet:mb-8 sheet:basis-full"
        action={
          <AlertAction onClick={copy}>
            <span className="grid">
              <span className={cn('col-start-1 row-start-1', copied && 'invisible')} aria-hidden={copied || undefined}>
                {COPY_LINK_LABEL}
              </span>
              <span className={cn('col-start-1 row-start-1 inline-flex items-center gap-2', !copied && 'invisible')} aria-hidden={!copied || undefined}>
                <Check className="size-4" aria-hidden="true" />
                {COPIED_LABEL}
              </span>
            </span>
          </AlertAction>
        }
      >
        <p>{PRINT_NOTICE}</p>
        {byHand && (
          <p className="mt-2">
            {COPY_BY_HAND_LEAD} <span className="break-all font-normal text-text-primary select-text">{window.location.href}</span>
          </p>
        )}
      </Alert>
      <span role="status" className="sr-only">
        {copied ? LINK_COPIED_ANNOUNCEMENT : ''}
      </span>
    </>
  );
}

function PrintAction() {
  const { appState } = useAppState();
  const [noticed, setNoticed] = useState(false);
  const requesting = useRef(false);

  async function print() {
    if (requesting.current) return;
    if (appState.printDialog === 'does-not-open') {
      setNoticed(true);
      return;
    }
    requesting.current = true;
    try {
      const start = await requestPrint().catch((): PrintStart => 'not-opened');
      setNoticed(start === 'not-opened' && runsAsInstalledIosApp());
    } finally {
      requesting.current = false;
    }
  }

  return (
    <div className="mb-8 grid gap-2 sheet:contents">
      <Button size="md" className={'w-full sheet:mb-8 sheet:w-auto'} onClick={print}>
        <Printer aria-hidden="true" />
        Print or save as PDF
      </Button>
      {noticed && <PrintNotice />}
      <p className="text-sm text-text-secondary sheet:hidden">{PHONE_LOG_HINT}</p>
    </div>
  );
}

export function ProgramDocumentPage({ view, backTo, backLabel, exerciseHrefOf }: BackTo & { view: ProgramView; exerciseHrefOf?: ExerciseHrefOf }) {
  return (
    <DocumentPage backTo={backTo} backLabel={backLabel} actions={<PrintAction />} frame="paper">
      <ProgramDocument view={view} exerciseHrefOf={exerciseHrefOf} />
    </DocumentPage>
  );
}

export function ProgramDocumentNotice({ backTo, backLabel, children }: BackTo & { children: ReactNode }) {
  return (
    <DocumentPage backTo={backTo} backLabel={backLabel} frame="gutter">
      {children}
    </DocumentPage>
  );
}

type LoadingDocumentProps = BackTo & { load: Exclude<ProgramLoadOutcome, 'ready'>; onRetry: () => void };

export function ProgramDocumentLoadState({ backTo, backLabel, load, onRetry }: LoadingDocumentProps) {
  return (
    <ProgramDocumentNotice backTo={backTo} backLabel={backLabel}>
      {load === 'loading' && <h1 className="sr-only">Program document</h1>}
      <ProgramLoadState load={load} onRetry={onRetry} headingLevel="h1" />
    </ProgramDocumentNotice>
  );
}

type UnavailableDocumentProps = BackTo & {
  icon: LucideIcon;
  title: string;
  description: string;
  way: { to: string; label: string };
};

export function ProgramDocumentUnavailable({ backTo, backLabel, icon, title, description, way }: UnavailableDocumentProps) {
  return (
    <ProgramDocumentNotice backTo={backTo} backLabel={backLabel}>
      <DeadEndPanel
        icon={icon}
        title={title}
        description={description}
        announcement="none"
        action={
          <Button variant="outline" size="md" asChild>
            <Link to={way.to}>{way.label}</Link>
          </Button>
        }
      />
    </ProgramDocumentNotice>
  );
}
