import { ChevronDown, Lock, RotateCcw, Trash2 } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";

import {
  cn,
  useIsDesktopViewport,
  WIDGET_TITLE_CLASS,
} from "~/shared/design-system/lib";
import {
  Button,
  InlineProblem,
  RowActionsMenu,
  type RowMenuAction,
} from "~/shared/design-system/primitives";

import {
  BLOCK_TYPE_LABELS,
  BlockLoss,
  type Block,
  type BlockStanding,
  type ClientLevel,
  type LibraryExercise,
  type ProgramLanguage,
  type SplitShape,
  type TrainingDays,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { BlockNumber } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/block-number";
import {
  blockProgress,
  BlockTypeSelect,
  ENDED_BLOCK_REASON,
  endedReason,
  hasStarted,
  landingText,
  landingWeekOf,
  longSpanText,
  STARTED_BLOCK_REASON,
  startsText,
  useBlockTypeChoice,
} from "./block-parts";
import { BlockSettings, PlainBlockSettings } from "./block-settings";
import { blockEditing } from "./builder-editing";
import {
  removeBlockRequest,
  useDestructiveConfirm,
} from "./destructive-confirm";
import { usePlaceHeading } from "./place-heading";
import type { BlockUnderWay } from "./plan-standings";
import {
  placeRefusalMessages,
  refusesLength,
  typeDescribedBy,
} from "./place-refusals";
import { useWeeksField } from "./weeks-field";

export type BlockHeaderProps = {
  blocks: Block[];
  index: number;
  underWay?: BlockUnderWay;
  language: ProgramLanguage;
  level: ClientLevel;
  libraryExercises: readonly LibraryExercise[];
  onChange: (block: Block) => void;
  onRemove: () => void;
  measureRef: (header: HTMLElement | null) => void;
};

const REBUILD = "Rebuild sessions";

type Rebuild = {
  title: string;
  next: Block;
  lines: string[];
  returnFocus?: HTMLElement | null;
};
const COLLAPSE_AFTER_PX = 80;

function useScrolledPast(threshold: number) {
  const ref = useRef<HTMLElement | null>(null);
  const [past, setPast] = useState(false);

  useEffect(() => {
    function onScroll(event: Event) {
      const container = event.target;
      if (
        !(container instanceof Element) ||
        !ref.current ||
        !container.contains(ref.current)
      ) {
        return;
      }
      setPast(container.scrollTop > threshold);
    }
    document.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });

    return () =>
      document.removeEventListener("scroll", onScroll, { capture: true });
  }, [threshold]);

  return { ref, past };
}

function useCollapsingSettings() {
  const scroll = useScrolledPast(COLLAPSE_AFTER_PX);
  const isDesktop = useIsDesktopViewport();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const toggleButton = useRef<HTMLButtonElement>(null);
  const refocusToggle = useRef(false);
  const collapsible = isDesktop && scroll.past;

  useEffect(() => {
    if (!scroll.past) setSettingsOpen(false);
  }, [scroll.past]);

  useEffect(() => {
    if (!refocusToggle.current) return;
    refocusToggle.current = false;
    toggleButton.current?.focus();
  }, [settingsOpen]);

  function toggle() {
    refocusToggle.current = true;
    setSettingsOpen((open) => !open);
  }

  return {
    headerRef: scroll.ref,
    collapsible,
    collapsed: collapsible && !settingsOpen,
    toggleButton,
    toggle,
  };
}

type SettingsToggleProps = {
  expanded: boolean;
  buttonRef: Ref<HTMLButtonElement>;
  onToggle: () => void;
};

function SettingsToggle({
  expanded,
  buttonRef,
  onToggle,
}: SettingsToggleProps) {
  return (
    <Button
      aria-expanded={expanded}
      aria-label="Block settings"
      onClick={onToggle}
      ref={buttonRef}
      size="icon-sm"
      variant="ghost"
    >
      <ChevronDown
        aria-hidden="true"
        className={cn("transition-transform motion-reduce:transition-none", {
          "rotate-180": expanded,
        })}
      />
    </Button>
  );
}

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function headerStandingText(
  block: Block,
  underWay: BlockUnderWay | undefined,
): string | null {
  if (!underWay) return null;
  const { standing } = underWay.place;
  const progress = blockProgress(block, standing);
  if (progress) return capitalised(progress);
  if (standing.status !== "upcoming") return null;
  const landingWeek = landingWeekOf(standing);

  return landingWeek === null
    ? capitalised(startsText(standing))
    : `${longSpanText(standing)} · ${landingText(underWay.client.firstName, landingWeek)}`;
}

function useBlockHeaderShell(measureRef: (header: HTMLElement | null) => void) {
  const settings = useCollapsingSettings();
  const { headerRef: scrollRef } = settings;
  const headerRef = useCallback(
    (element: HTMLElement | null) => {
      scrollRef.current = element;
      measureRef(element);
    },
    [scrollRef, measureRef],
  );
  const toggleControl = {
    buttonRef: settings.toggleButton,
    onToggle: settings.toggle,
  };

  return {
    headerRef,
    collapsed: settings.collapsed,
    barToggle: { ...toggleControl, expanded: false },
    titleToggle: settings.collapsible
      ? { ...toggleControl, expanded: true }
      : null,
  };
}

type HeaderShell = ReturnType<typeof useBlockHeaderShell>;

type BarProps = { block: Block; index: number; status: string | null };

function CollapsedBlockBar({
  block,
  index,
  status,
  toggle,
}: BarProps & { toggle: SettingsToggleProps }) {
  return (
    <div
      className="flex items-center gap-3 py-2 pr-2 pl-4"
      data-parity="block-collapsed-bar"
    >
      <BlockNumber block={block} index={index} size="md" />
      <p className={cn(WIDGET_TITLE_CLASS, "truncate")}>
        {`${BLOCK_TYPE_LABELS[block.type]} · ${block.weeks} wk`}
      </p>
      {status && (
        <p className="truncate text-sm text-text-secondary">{status}</p>
      )}
      <div className="ml-auto">
        <SettingsToggle {...toggle} />
      </div>
    </div>
  );
}

type BlockAction = Pick<RowMenuAction, "disabledReason" | "onSelect">;

type BlockActions = { reset: BlockAction; remove: BlockAction };

type BlockTitleBarProps = BarProps & {
  title: ReactNode;
  toggle: SettingsToggleProps | null;
  actions: BlockActions;
};

function BlockTitleBar({
  block,
  index,
  status,
  title,
  toggle,
  actions,
}: BlockTitleBarProps) {
  return (
    <div
      className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border-subtle py-2.5 pr-2 pl-4"
      data-parity="block-title-bar"
    >
      <BlockNumber block={block} index={index} size="md" />
      {title}
      <div className="ml-auto flex items-center gap-1 sm:order-last">
        {toggle && <SettingsToggle {...toggle} />}
        <RowActionsMenu
          actions={[
            {
              name: "reset",
              label: "Reset to split",
              icon: RotateCcw,
              ...actions.reset,
            },
            {
              name: "remove",
              label: "Remove block",
              icon: Trash2,
              tone: "destructive",
              ...actions.remove,
            },
          ]}
          label="Block actions"
          parityRoot="BlockActionsMenu"
          size="xs"
        />
      </div>
      {status && (
        <p
          className="min-w-0 basis-full pl-11 text-sm text-pretty text-text-secondary sm:flex-1 sm:basis-0 sm:pl-0"
          data-parity="block-status"
        >
          {status}
        </p>
      )}
    </div>
  );
}

type Ended = Extract<BlockStanding, { status: "ended" }>;

function EndedReasonStrip({
  id,
  firstName,
  standing,
}: {
  id: string;
  firstName: string;
  standing: Ended;
}) {
  return (
    <p
      className="flex items-start gap-2 border-b border-border-subtle bg-surface-quiet px-4 py-2.5 text-sm text-text-secondary"
      data-parity="block-ended-reason"
      id={id}
    >
      <Lock aria-hidden="true" className="mt-0.5 shrink-0" size={16} />
      {endedReason(firstName, standing)}
    </p>
  );
}

type TypeProblem = { id: string; text: string };

function BlockRefusals({
  id,
  typeProblem,
  messages,
}: {
  id: string;
  typeProblem: TypeProblem | null;
  messages: readonly string[];
}) {
  return (
    <div
      className="grid gap-1 border-b border-border-subtle px-4 py-2.5"
      data-parity="block-refusals"
      id={id}
    >
      {typeProblem && (
        <InlineProblem id={typeProblem.id} role="alert">
          {typeProblem.text}
        </InlineProblem>
      )}
      {messages.map((message) => (
        <InlineProblem key={message}>{message}</InlineProblem>
      ))}
    </div>
  );
}

type BlockHeaderFrameProps = BarProps & {
  shell: HeaderShell;
  describedBy: string | undefined;
  expanded: ReactNode;
  dialog: ReactNode;
};

function BlockHeaderFrame({
  block,
  index,
  status,
  shell,
  describedBy,
  expanded,
  dialog,
}: BlockHeaderFrameProps) {
  return (
    <header
      className={cn(
        "z-10 rounded-card border border-border-default bg-surface-base shadow-card lg:sticky lg:-top-6",
        { "lg:rounded-t-none lg:border-t-0": shell.collapsed },
      )}
      data-parity="block-header"
      ref={shell.headerRef}
    >
      <h2 aria-describedby={describedBy} className="sr-only">
        {BLOCK_TYPE_LABELS[block.type]}
      </h2>
      {shell.collapsed ? (
        <CollapsedBlockBar
          block={block}
          index={index}
          status={status}
          toggle={shell.barToggle}
        />
      ) : (
        expanded
      )}
      {dialog}
    </header>
  );
}

export function BlockHeader({
  blocks,
  index,
  underWay,
  language,
  level,
  libraryExercises,
  onChange,
  onRemove,
  measureRef,
}: BlockHeaderProps) {
  const block = blocks[index];
  const confirm = useDestructiveConfirm();
  const placeHeading = usePlaceHeading();
  const refusalsId = useId();
  const standing = underWay?.place.standing;
  const placeRefusals = underWay?.place.refusals ?? [];
  const lengthRefused = refusesLength(placeRefusals);
  const weeks = useWeeksField({
    block,
    underWay,
    refusedBy: lengthRefused ? refusalsId : undefined,
    onCommit: (value) => onChange({ ...block, weeks: value }),
  });
  const typeChoice = useBlockTypeChoice(underWay?.place, (type) =>
    onChange(
      blockEditing.blockWithType(block, type, {
        previous: blocks[index - 1],
        level,
        libraryExercises,
      }),
    ),
  );
  const typeProblem = typeChoice.problem;
  const refusalMessages = placeRefusalMessages(placeRefusals, blocks);
  const hasProblems = typeProblem !== null || refusalMessages.length > 0;
  const status = headerStandingText(block, underWay);
  const shell = useBlockHeaderShell(measureRef);

  function rebuild({ next, ...request }: Rebuild) {
    confirm.request({
      ...request,
      confirmLabel: REBUILD,
      apply: () => onChange(next),
    });
  }

  const changeShape = (shape: SplitShape, trigger: HTMLElement | null) =>
    rebuild({
      title: "Change the split?",
      next: blockEditing.blockWithSplit(block, shape, language),
      lines: BlockLoss.describe(block, { kind: "split" }),
      returnFocus: trigger,
    });
  const changeTrainingDays = (
    days: TrainingDays,
    trigger: HTMLElement | null,
  ) =>
    rebuild({
      title: "Change training days?",
      next: blockEditing.relayoutBlock(block, days),
      lines: BlockLoss.describe(block, { kind: "training-days", days }),
      returnFocus: trigger,
    });
  const actions: BlockActions = {
    reset: {
      onSelect: () =>
        rebuild({
          title: "Reset to the split?",
          next: blockEditing.blockWithSplit(block, block.split.shape, language),
          lines: BlockLoss.describe(block, { kind: "reset" }),
        }),
    },
    remove: {
      disabledReason: hasStarted(standing) ? STARTED_BLOCK_REASON : undefined,
      onSelect: () =>
        confirm.request({
          ...removeBlockRequest({ block, index, apply: onRemove }),
          focusAfterApply: () => placeHeading.current,
        }),
    },
  };

  return (
    <BlockHeaderFrame
      block={block}
      describedBy={undefined}
      dialog={confirm.dialog}
      expanded={
        <>
          <BlockTitleBar
            actions={actions}
            block={block}
            index={index}
            status={status}
            title={
              <BlockTypeSelect
                appearance="title"
                label="Block type"
                onChange={typeChoice.choose}
                problemId={typeDescribedBy({
                  typeProblemId: typeProblem?.id,
                  rowProblemsId: hasProblems ? refusalsId : undefined,
                  lengthRefused,
                })}
                value={block.type}
              />
            }
            toggle={shell.titleToggle}
          />
          {hasProblems && (
            <BlockRefusals
              id={refusalsId}
              messages={refusalMessages}
              typeProblem={typeProblem}
            />
          )}
          <BlockSettings
            block={block}
            onChange={onChange}
            onChangeShape={changeShape}
            onChangeTrainingDays={changeTrainingDays}
            weeks={weeks}
          />
        </>
      }
      index={index}
      shell={shell}
      status={status}
    />
  );
}

type EndedBlockHeaderProps = Pick<
  BlockHeaderProps,
  "blocks" | "index" | "measureRef" | "onRemove"
> & { underWay: BlockUnderWay };

/** The header of an ended block: its settings as a record, with nothing to change. */
export function EndedBlockHeader({
  blocks,
  index,
  underWay,
  measureRef,
  onRemove,
}: EndedBlockHeaderProps) {
  const block = blocks[index];
  const confirm = useDestructiveConfirm();
  const placeHeading = usePlaceHeading();
  const refusalsId = useId();
  const endedReasonId = useId();
  const { standing } = underWay.place;
  const refusalMessages = placeRefusalMessages(underWay.place.refusals, blocks);
  const status = headerStandingText(block, underWay);
  const shell = useBlockHeaderShell(measureRef);
  const actions: BlockActions = {
    reset: { disabledReason: ENDED_BLOCK_REASON, onSelect: () => undefined },
    remove: {
      disabledReason: STARTED_BLOCK_REASON,
      onSelect: () =>
        confirm.request({
          ...removeBlockRequest({ block, index, apply: onRemove }),
          focusAfterApply: () => placeHeading.current,
        }),
    },
  };

  return (
    <BlockHeaderFrame
      block={block}
      describedBy={shell.collapsed ? undefined : endedReasonId}
      dialog={confirm.dialog}
      expanded={
        <>
          <BlockTitleBar
            actions={actions}
            block={block}
            index={index}
            status={status}
            title={
              <p className="px-2 text-lg font-semibold text-text-primary">
                {BLOCK_TYPE_LABELS[block.type]}
              </p>
            }
            toggle={shell.titleToggle}
          />
          {standing.status === "ended" && (
            <EndedReasonStrip
              firstName={underWay.client.firstName}
              id={endedReasonId}
              standing={standing}
            />
          )}
          {refusalMessages.length > 0 && (
            <BlockRefusals
              id={refusalsId}
              messages={refusalMessages}
              typeProblem={null}
            />
          )}
          <PlainBlockSettings block={block} />
        </>
      }
      index={index}
      shell={shell}
      status={status}
    />
  );
}
