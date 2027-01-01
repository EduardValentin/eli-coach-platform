import {
  cn,
  formatDayMonth,
  useCalendarDayTimeZone,
  useIsDesktopViewport,
  WIDGET_TITLE_CLASS,
} from "~/shared/design-system/lib";
import {
  Alert,
  AlertAction,
  Button,
  buttonVariants,
  DisabledActionHint,
  RowActionsMenu,
  type RowMenuAction,
} from "~/shared/design-system/primitives";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Library,
  Send,
  Trash2,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { Link } from "react-router";

import { coachClientPath } from "~/bounded-contexts/clients/public/paths";

import type {
  ProgramDraftClientProfile,
  ProgramDraftView,
} from "~/bounded-contexts/programs/training-programs/public/program-draft";
import {
  PublishRefusals,
  type Block,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import {
  ClientProfilePopover,
  ClientProfileTrigger,
} from "./client-profile-popover";
import { calendarDayOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import type { FindingTarget, ListedFindings } from "./draft-findings";
import { DraftReview } from "./draft-review";
import { publishHoldReason, type PublishHold } from "./publish-refusal-list";
import type { DraftSaving, SaveState } from "./use-autosaved-draft";

export type BuilderClient = ProgramDraftView["client"];

type PublishAction = {
  now: string;
  opensAt: string | null;
  onPublish: () => void;
  button: RefObject<HTMLButtonElement | null>;
};

type DraftReviewFindings = ListedFindings & {
  blocks: readonly Block[];
  onOpenFinding: (target: FindingTarget) => void;
  arriveAtFinding: () => HTMLElement | null;
  onRestore: () => void;
};

type DiscardAction = {
  onDiscard: () => void;
  menuTrigger: RefObject<HTMLButtonElement | null>;
};

/** The published version a later draft was started from; absent or null for a draft of version 1. */
type BasedOn = { versionNumber: number; publishedAt: string } | null;

type PanelToggle = { open: boolean; onToggle: () => void };

/** What the top bar shows of the panel another part of the app puts beside the draft. */
export type TopBarSidePanel = PanelToggle & { label: string; icon: LucideIcon };

type EditorTopBarProps = {
  client: BuilderClient;
  versionNumber: number;
  basedOn?: BasedOn;
  coachingEnded: boolean;
  clientProfile: ProgramDraftClientProfile | null;
  library: PanelToggle | null;
  sidePanel: TopBarSidePanel;
  railToggle: ReactNode;
  placeTitle: string;
  placeHeading: RefObject<HTMLHeadingElement | null>;
  onOverview: (() => void) | null;
  saving: DraftSaving;
  publish: PublishAction;
  review: DraftReviewFindings;
  discard: DiscardAction;
};

const PLACE_TITLE_CLASS = cn(WIDGET_TITLE_CLASS, "break-words outline-none");

const SAVE_STATE_LABEL: Record<SaveState, string | null> = {
  unchanged: null,
  saving: "Saving…",
  saved: "Saved",
  "not-saved": null,
  "changed-elsewhere": "Changed elsewhere",
};

export function clientName({ firstName, lastName }: BuilderClient): string {
  return `${firstName} ${lastName}`.trim();
}

type DraftLineInput = Pick<
  EditorTopBarProps,
  "client" | "versionNumber" | "basedOn" | "coachingEnded"
>;

function draftLine(
  { client, versionNumber, basedOn, coachingEnded }: DraftLineInput,
  timeZone: string,
) {
  return [
    `${clientName(client)} · v${versionNumber} draft`,
    ...(basedOn
      ? [
          `from v${basedOn.versionNumber}, ${formatDayMonth(basedOn.publishedAt, timeZone)}`,
        ]
      : []),
    ...(coachingEnded ? ["coaching ended"] : []),
  ].join(" · ");
}

function SaveStateNote({ state }: { state: SaveState }) {
  const label = SAVE_STATE_LABEL[state];
  if (!label) return null;
  const notSaved = state === "changed-elsewhere";

  return (
    <>
      {" "}
      <span className="whitespace-nowrap">
        {"· "}
        <span
          className={cn({
            "inline-flex items-center gap-1 align-top font-medium text-feedback-danger":
              notSaved,
          })}
        >
          {notSaved && <AlertCircle aria-hidden="true" size={12} />}
          {label}
        </span>
      </span>
    </>
  );
}

function focusIsLost(): boolean {
  return (
    document.activeElement === null || document.activeElement === document.body
  );
}

function useFocusMovedToHeadingOnClose(
  placeHeading: RefObject<HTMLHeadingElement | null>,
) {
  useEffect(
    () => () => {
      if (focusIsLost()) placeHeading.current?.focus();
    },
    [placeHeading],
  );
}

type FailedSaveAlertProps = Pick<DraftSaving, "retrying" | "retryNow"> & {
  placeHeading: RefObject<HTMLHeadingElement | null>;
};

function FailedSaveAlert({
  retrying,
  retryNow,
  placeHeading,
}: FailedSaveAlertProps) {
  useFocusMovedToHeadingOnClose(placeHeading);

  return (
    <Alert
      action={
        <AlertAction
          aria-disabled={retrying || undefined}
          className="aria-disabled:opacity-100"
          onClick={retrying ? undefined : retryNow}
        >
          {retrying ? "Trying again…" : "Try again now"}
        </AlertAction>
      }
      className="order-last basis-full"
    >
      A connection or server problem is stopping your latest changes from
      saving. They’re still here, and saving keeps trying.
    </Alert>
  );
}

type PlaceProps = Pick<
  EditorTopBarProps,
  "placeTitle" | "placeHeading" | "onOverview"
>;

function Place({ placeTitle, placeHeading, onOverview }: PlaceProps) {
  const heading = (
    <h1 className={PLACE_TITLE_CLASS} ref={placeHeading} tabIndex={-1}>
      {placeTitle}
    </h1>
  );
  if (!onOverview) return heading;

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1">
        <li className="shrink-0">
          <button
            className={cn(
              WIDGET_TITLE_CLASS,
              "relative hit-area rounded-tile text-text-secondary transition-colors hover:text-text-primary",
            )}
            onClick={onOverview}
            type="button"
          >
            Overview
          </button>
        </li>
        <li aria-current="page" className="flex min-w-0 items-center gap-1">
          <ChevronRight
            aria-hidden="true"
            className="shrink-0 text-text-secondary"
            size={16}
          />
          {heading}
        </li>
      </ol>
    </nav>
  );
}

type StartDateHold = Extract<PublishHold, { code: "start-date-not-reached" }>;

function startDateHoldOf(
  { now, opensAt }: Pick<PublishAction, "now" | "opensAt">,
  timeZone: string,
): StartDateHold | null {
  if (opensAt === null) return null;
  const opensOn = calendarDayOf(opensAt, timeZone);
  const held = PublishRefusals.startDateOf(
    calendarDayOf(now, timeZone),
    opensOn,
  );

  return held && { code: held.code, opensOn };
}

function PublishButton({
  publish,
  holdReason,
}: {
  publish: PublishAction;
  holdReason: string | null;
}) {
  const button = (
    <Button onClick={publish.onPublish} ref={publish.button} size="sm">
      <Send aria-hidden="true" size={16} />
      <span className="@max-[20em]:sr-only">Publish</span>
    </Button>
  );
  if (!holdReason) return button;

  return <DisabledActionHint reason={holdReason}>{button}</DisabledActionHint>;
}

export function EditorTopBar({
  client,
  versionNumber,
  basedOn,
  coachingEnded,
  clientProfile,
  library,
  sidePanel,
  railToggle,
  placeTitle,
  placeHeading,
  onOverview,
  saving,
  publish,
  review,
  discard,
}: EditorTopBarProps) {
  const timeZone = useCalendarDayTimeZone();
  const startDateHold = startDateHoldOf(publish, timeZone);
  const hold: PublishHold | null = coachingEnded
    ? { code: "coaching-ended" }
    : startDateHold;
  const listedRefusals = [
    ...review.refusals,
    ...(startDateHold ? [startDateHold] : []),
  ];
  const [profileOpen, setProfileOpen] = useState(false);
  const profileReturnFocus = useRef<HTMLElement | null>(null);
  const draftActions = useRef<HTMLSpanElement>(null);
  const showsToolbarIcons = useIsDesktopViewport();
  const libraryActions: RowMenuAction[] = library
    ? [
        {
          name: "library",
          label: library.open ? "Close exercise library" : "Exercise library",
          icon: Library,
          onSelect: library.onToggle,
        },
      ]
    : [];
  const sidePanelAction: RowMenuAction = {
    name: "side-panel",
    label: sidePanel.label,
    icon: sidePanel.icon,
    onSelect: sidePanel.onToggle,
  };
  const profileAction: RowMenuAction = {
    name: "profile",
    label: "Client profile",
    icon: UserRound,
    onSelect: () => {
      profileReturnFocus.current =
        draftActions.current?.querySelector("button") ?? null;
      setProfileOpen(true);
    },
  };
  const narrowScreenActions: RowMenuAction[] = showsToolbarIcons
    ? []
    : [...libraryActions, sidePanelAction, profileAction];
  const discardAction: RowMenuAction = {
    name: "discard",
    label: "Discard draft",
    icon: Trash2,
    tone: "destructive",
    onSelect: discard.onDiscard,
  };

  return (
    <header
      className={cn(
        "@container flex min-h-16 shrink-0 flex-wrap items-center gap-x-2 gap-y-2 border-b border-border-default bg-surface-base px-3 py-2 lg:gap-x-4 lg:px-6",
        { "max-h-[50dvh] overflow-y-auto": saving.failing },
      )}
    >
      <nav aria-label="Editor" className="flex shrink-0 items-center gap-4">
        <Link
          aria-label={`Back to ${clientName(client)}`}
          className={buttonVariants({ size: "icon-sm", variant: "ghost" })}
          to={coachClientPath(client.clientId)}
        >
          <ArrowLeft size={20} />
        </Link>
        {railToggle}
      </nav>
      <div className="grid min-w-0 flex-1 gap-0.5 max-sm:order-last max-sm:basis-full max-sm:px-1">
        <p className="text-xs break-words text-text-secondary">
          {draftLine(
            { client, versionNumber, basedOn, coachingEnded },
            timeZone,
          )}
          {!saving.failing && <SaveStateNote state={saving.state} />}
        </p>
        <Place
          onOverview={onOverview}
          placeHeading={placeHeading}
          placeTitle={placeTitle}
        />
      </div>
      <ClientProfilePopover
        name={clientName(client)}
        onOpenChange={(open) => {
          if (open) profileReturnFocus.current = null;
          setProfileOpen(open);
        }}
        open={profileOpen}
        profile={clientProfile}
        returnFocus={profileReturnFocus}
      >
        <div className="ml-auto flex min-w-0 shrink-0 items-center justify-end gap-4 sm:flex-wrap">
          <DraftReview
            blocks={review.blocks}
            client={client}
            coachingEnded={coachingEnded}
            arriveAtFinding={review.arriveAtFinding}
            onOpenFinding={review.onOpenFinding}
            onRestore={review.onRestore}
            refusals={listedRefusals}
            warnings={review.warnings}
          />
          {showsToolbarIcons && <ClientProfileTrigger />}
          {showsToolbarIcons && (
            <Button
              aria-label={sidePanel.label}
              aria-pressed={sidePanel.open}
              onClick={sidePanel.onToggle}
              size="icon-sm"
              variant="ghost"
            >
              <sidePanel.icon size={20} />
            </Button>
          )}
          {showsToolbarIcons && library && (
            <Button
              aria-label="Exercise library"
              aria-pressed={library.open}
              onClick={library.onToggle}
              size="icon-sm"
              variant="ghost"
            >
              <Library size={20} />
            </Button>
          )}
          <PublishButton
            holdReason={hold && publishHoldReason(hold, client.gender)}
            publish={publish}
          />
          <span className="contents" ref={draftActions}>
            <RowActionsMenu
              actions={[...narrowScreenActions, discardAction]}
              label="Draft actions"
              triggerRef={discard.menuTrigger}
            />
          </span>
        </div>
      </ClientProfilePopover>
      {saving.failing && (
        <FailedSaveAlert
          placeHeading={placeHeading}
          retrying={saving.retrying}
          retryNow={saving.retryNow}
        />
      )}
    </header>
  );
}
