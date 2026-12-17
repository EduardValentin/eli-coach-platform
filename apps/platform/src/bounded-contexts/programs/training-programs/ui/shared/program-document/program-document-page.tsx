import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Printer, type LucideIcon } from "lucide-react";
import { Link } from "react-router";

import { DeadEndPanel } from "~/shared/design-system/layout";
import { cn } from "~/shared/design-system/lib";
import { PortalBackLink } from "~/shared/design-system/portal";
import {
  Alert,
  AlertAction,
  Button,
  buttonVariants,
  SkipLink,
} from "~/shared/design-system/primitives";

import type { DocumentReading } from "./document-reading";
import type { ExerciseHrefOf } from "./exercise-links";
import {
  requestPrint,
  runsAsInstalledIosApp,
  type PrintStart,
} from "./print-request";
import {
  DOCUMENT_SHEET_WIDTH_CLASS,
  ProgramDocument,
} from "./program-document";

const MAIN_ID = "program-document";
const COLUMN_CLASS = cn("mx-auto w-full", DOCUMENT_SHEET_WIDTH_CLASS);
const PHONE_LOG_HINT =
  "Your log prints with the PDF: each training day gets a page with a pink column. Fill it in by hand and photograph it for your check-in form.";

const PRINT_NOTICE =
  "The print dialog didn’t open. Copy the link and open it in Safari to print. Safari may ask you to sign in.";
const COPY_LINK_LABEL = "Copy link";
const COPIED_LABEL = "Copied";
const LINK_COPIED_ANNOUNCEMENT = "Link copied";
const COPY_BY_HAND_LEAD = "Copy this address:";
const COPIED_MS = 4000;

export type BackTo = { backTo: string; backLabel: string };

type MainFrame = "paper" | "gutter";

const MAIN_FRAME_CLASS: Record<MainFrame, string> = {
  paper:
    "sheet:overflow-hidden sheet:border sheet:border-border-default sheet:shadow-card print:overflow-visible! print:border-0! print:shadow-none!",
  gutter: "px-4",
};

type DocumentPageProps = BackTo & {
  actions?: ReactNode;
  frame: MainFrame;
  children: ReactNode;
};

function DocumentPage({
  backTo,
  backLabel,
  actions,
  frame,
  children,
}: DocumentPageProps) {
  return (
    <div
      className="min-h-screen bg-surface-page pb-12 print:min-h-0 print:bg-white print:p-0"
      data-program-page
    >
      <div className="print:hidden">
        <SkipLink targetId={MAIN_ID} />
      </div>
      <header
        className={cn(
          COLUMN_CLASS,
          "px-4 pt-6 sheet:flex sheet:flex-wrap sheet:items-center sheet:justify-between sheet:gap-x-6 print:hidden!",
        )}
      >
        <PortalBackLink to={backTo}>{backLabel}</PortalBackLink>
        {actions}
      </header>
      <main
        className={cn(COLUMN_CLASS, MAIN_FRAME_CLASS[frame])}
        id={MAIN_ID}
        tabIndex={-1}
      >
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
        action={
          <AlertAction onClick={copy}>
            <span className="grid">
              <span
                aria-hidden={copied || undefined}
                className={cn("col-start-1 row-start-1", copied && "invisible")}
              >
                {COPY_LINK_LABEL}
              </span>
              <span
                aria-hidden={!copied || undefined}
                className={cn(
                  "col-start-1 row-start-1 inline-flex items-center gap-2",
                  !copied && "invisible",
                )}
              >
                <Check aria-hidden="true" className="size-4" />
                {COPIED_LABEL}
              </span>
            </span>
          </AlertAction>
        }
        className="sheet:order-last sheet:-mt-5 sheet:mb-8 sheet:basis-full"
      >
        <p>{PRINT_NOTICE}</p>
        {byHand && (
          <p className="mt-2">
            {COPY_BY_HAND_LEAD}{" "}
            <span className="font-normal break-all text-text-primary select-text">
              {window.location.href}
            </span>
          </p>
        )}
      </Alert>
      <span className="sr-only" role="status">
        {copied ? LINK_COPIED_ANNOUNCEMENT : ""}
      </span>
    </>
  );
}

function PrintAction() {
  const [noticed, setNoticed] = useState(false);
  const requesting = useRef(false);

  async function print() {
    if (requesting.current) return;
    requesting.current = true;
    try {
      const start = await requestPrint().catch((): PrintStart => "not-opened");
      setNoticed(start === "not-opened" && runsAsInstalledIosApp());
    } finally {
      requesting.current = false;
    }
  }

  return (
    <div className="mb-8 grid gap-2 sheet:contents">
      <Button
        className="w-full sheet:mb-8 sheet:w-auto"
        onClick={print}
        size="md"
      >
        <Printer aria-hidden="true" />
        Print or save as PDF
      </Button>
      {noticed && <PrintNotice />}
      <p className="text-sm text-text-secondary sheet:hidden">
        {PHONE_LOG_HINT}
      </p>
    </div>
  );
}

export function ProgramDocumentPage({
  reading,
  exerciseHrefOf,
  backTo,
  backLabel,
}: BackTo & { reading: DocumentReading; exerciseHrefOf: ExerciseHrefOf }) {
  return (
    <DocumentPage
      actions={<PrintAction />}
      backLabel={backLabel}
      backTo={backTo}
      frame="paper"
    >
      <ProgramDocument exerciseHrefOf={exerciseHrefOf} reading={reading} />
    </DocumentPage>
  );
}

export function ProgramDocumentNotice({
  backTo,
  backLabel,
  children,
}: BackTo & { children: ReactNode }) {
  return (
    <DocumentPage backLabel={backLabel} backTo={backTo} frame="gutter">
      {children}
    </DocumentPage>
  );
}

type UnavailableDocumentProps = BackTo & {
  icon: LucideIcon;
  title: string;
  description: string;
  way: { to: string; label: string };
};

export function ProgramDocumentUnavailable({
  backTo,
  backLabel,
  icon: Icon,
  title,
  description,
  way,
}: UnavailableDocumentProps) {
  return (
    <ProgramDocumentNotice backLabel={backLabel} backTo={backTo}>
      <DeadEndPanel
        action={
          <Link
            className={buttonVariants({ size: "md", variant: "outline" })}
            to={way.to}
          >
            {way.label}
          </Link>
        }
        announcement="none"
        description={description}
        icon={<Icon aria-hidden="true" size={36} />}
        title={title}
      />
    </ProgramDocumentNotice>
  );
}
