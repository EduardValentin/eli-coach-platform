import { cn, EYEBROW_CLASS } from "~/shared/design-system/lib";
import { Button } from "~/shared/design-system/primitives";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "~/shared/design-system/tabs";
import { cva } from "class-variance-authority";
import { AlertCircle, GanttChart, Plus } from "lucide-react";
import { useId, type KeyboardEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router";

import {
  BLOCK_TYPE_LABELS,
  BlockFilling,
  PlanSequence,
  type Block,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { BlockNumber } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/block-number";
import { blockSpan } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/plan-weeks";
import {
  currentWeekText,
  endedText,
  fromText,
  landingText,
  landingWeekOf,
  startsText,
} from "./block-parts";
import { modeLocation, type EditorMode } from "./editor-mode";
import {
  DAILY_TARGETS,
  isSameSection,
  MEAL_PLAN,
  OVERVIEW,
  sectionHash,
  type EditorSection,
} from "./editor-section";
import { blockIdOf } from "./place-refusals";
import { PlanStrip } from "./plan-timeline";
import type { PlanStandings } from "./plan-standings";

export type EditorRailView =
  | { mode: "structure" }
  | { mode: "texts"; toWrite: (section: EditorSection) => number };

type EditorRailProps = {
  clientId: string;
  view: EditorRailView;
  blocks: readonly Block[];
  standings?: PlanStandings;
  selected: EditorSection;
  onSelect: (section: EditorSection) => void;
  onAddBlock: () => void;
};

type Detail = { text: string; tone: "muted" | "warning" | "default" };

const MODES: readonly EditorMode[] = ["structure", "texts"];

const MODE_LABELS: Record<EditorMode, string> = {
  structure: "Structure",
  texts: "Texts",
};

const railEntryVariants = cva(
  "w-full rounded-card border text-left text-sm transition-colors",
  {
    variants: {
      state: {
        idle: "border-control-border-soft bg-surface-base hover:bg-surface-quiet",
        current: "border-text-primary bg-surface-quiet shadow-card",
      },
    },
  },
);

function counted(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function weekSpanText(blocks: readonly Block[], index: number): string {
  const { startWeek, endWeek } = blockSpan(blocks, index);

  return startWeek === endWeek
    ? `week ${startWeek}`
    : `weeks ${startWeek}–${endWeek}`;
}

function standingDetails(
  blocks: readonly Block[],
  index: number,
  standings: PlanStandings | undefined,
): Detail[] {
  if (!standings) return [{ text: weekSpanText(blocks, index), tone: "muted" }];
  const { standing } = standings.places[index];
  if (standing.status === "ended") {
    return [{ text: endedText(standing), tone: "muted" }];
  }
  if (standing.status === "current") {
    return [
      { text: currentWeekText(blocks[index], standing), tone: "default" },
    ];
  }
  const landingWeek = landingWeekOf(standing);
  if (landingWeek === null) {
    return [{ text: startsText(standing), tone: "muted" }];
  }

  return [
    { text: fromText(standing), tone: "default" },
    {
      text: landingText(standings.client.firstName, landingWeek),
      tone: "warning",
    },
  ];
}

function detailsOf(
  blocks: readonly Block[],
  index: number,
  standings: PlanStandings | undefined,
): Detail[] {
  const block = blocks[index];
  const empty = block.sessions.length - BlockFilling.filledSessionCount(block);
  const dates = standingDetails(blocks, index, standings);
  const ended = standings?.places[index].standing.status === "ended";

  return empty > 0
    ? [
        ...dates,
        {
          text: `${counted(empty, "session")} empty`,
          tone: ended ? "muted" : "warning",
        },
      ]
    : dates;
}

function textsDetail(toWrite: number): Detail {
  return toWrite === 0
    ? { text: "All texts ready", tone: "muted" }
    : { text: `${toWrite} to write`, tone: "warning" };
}

function textsDetailsOf(
  blocks: readonly Block[],
  index: number,
  {
    standings,
    toWrite,
  }: {
    standings: PlanStandings | undefined;
    toWrite: (section: EditorSection) => number;
  },
): Detail[] {
  if (standings?.places[index].standing.status === "ended") {
    return standingDetails(blocks, index, standings);
  }

  return [textsDetail(toWrite({ kind: "block", blockId: blocks[index].id }))];
}

function blocksWithProblems(
  blocks: readonly Block[],
  standings: PlanStandings | undefined,
): Set<string> {
  const placeRefused = (standings?.placeRefusals ?? []).flatMap(
    (refusal) => blockIdOf(refusal) ?? [],
  );

  return new Set([
    ...PlanSequence.problemsOf(blocks).map((problem) => problem.blockId),
    ...placeRefused,
  ]);
}

function DetailLine({ detail }: { detail: Detail }) {
  return (
    <span
      className={cn("text-xs", {
        "text-text-secondary": detail.tone === "muted",
        "text-feedback-warning": detail.tone === "warning",
        "text-text-label": detail.tone === "default",
      })}
    >
      {` ${detail.text}`}
    </span>
  );
}

function ProblemMark() {
  return (
    <span className="text-feedback-danger">
      <AlertCircle aria-hidden="true" size={16} />
      <span className="sr-only"> has a problem</span>
    </span>
  );
}

function RailGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const titleId = useId();

  return (
    <div className="grid gap-2">
      <p className={cn(EYEBROW_CLASS, "px-3")} id={titleId}>
        {title}
      </p>
      <ul aria-labelledby={titleId} className="grid gap-3">
        {children}
      </ul>
    </div>
  );
}

type BlockEntryProps = {
  blocks: readonly Block[];
  index: number;
  details: readonly Detail[];
  problem: boolean;
  current: boolean;
  onClick: () => void;
};

function BlockEntry({
  blocks,
  index,
  details,
  problem,
  current,
  onClick,
}: BlockEntryProps) {
  const block = blocks[index];

  return (
    <li>
      <button
        aria-current={current ? "true" : undefined}
        className={cn(
          railEntryVariants({ state: current ? "current" : "idle" }),
          "grid gap-0.5 px-3 py-2",
        )}
        onClick={onClick}
        type="button"
      >
        <span
          className={cn("flex items-center gap-2 text-text-primary", {
            "font-medium": current,
          })}
        >
          <BlockNumber block={block} index={index} size="xs" />
          <span className="sr-only">{`${index + 1} `}</span>
          {BLOCK_TYPE_LABELS[block.type]}
          {problem && <ProblemMark />}
        </span>
        {details.map((detail) => (
          <DetailLine detail={detail} key={detail.text} />
        ))}
      </button>
    </li>
  );
}

function NutritionEntry({
  label,
  current,
  onClick,
}: {
  label: string;
  current: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        aria-current={current ? "true" : undefined}
        className={cn(
          railEntryVariants({ state: current ? "current" : "idle" }),
          "relative hit-area p-3 text-text-primary",
          { "font-semibold": current, "font-medium": !current },
        )}
        onClick={onClick}
        type="button"
      >
        {label}
      </button>
    </li>
  );
}

/** Space follows a link as Enter does, since a tab is pressed with either. */
function followOnSpace(event: KeyboardEvent<HTMLAnchorElement>) {
  if (event.key !== " ") return;
  event.preventDefault();
  event.currentTarget.click();
}

/** Only the open mode's panel is rendered, so the other tab names none. */
const NO_PANEL = { "aria-controls": undefined };

function ModeSwitch({
  clientId,
  open,
  selected,
}: Pick<EditorRailProps, "clientId" | "selected"> & { open: EditorMode }) {
  const { search } = useLocation();
  const hash = sectionHash(selected);

  return (
    <TabsList aria-label="Editing mode" className="w-full">
      {MODES.map((mode) => (
        <TabsTrigger
          asChild
          key={mode}
          value={mode}
          {...(mode === open ? {} : NO_PANEL)}
        >
          <Link
            onKeyDown={followOnSpace}
            to={modeLocation(mode, { clientId, search, hash })}
          >
            {MODE_LABELS[mode]}
          </Link>
        </TabsTrigger>
      ))}
    </TabsList>
  );
}

export function EditorRail({
  clientId,
  view,
  blocks,
  standings,
  selected,
  onSelect,
  onAddBlock,
}: EditorRailProps) {
  const overviewCurrent = isSameSection(OVERVIEW, selected);
  const structure = view.mode === "structure";
  const flagged = structure
    ? blocksWithProblems(blocks, standings)
    : new Set<string>();
  const detailsAt = (index: number) =>
    view.mode === "structure"
      ? detailsOf(blocks, index, standings)
      : textsDetailsOf(blocks, index, { standings, toWrite: view.toWrite });

  return (
    <Tabs className="gap-6 p-3" value={view.mode} variant="segmented">
      <ModeSwitch clientId={clientId} open={view.mode} selected={selected} />
      <TabsContent tabIndex={-1} value={view.mode}>
        <nav aria-label="Program sections" className="grid content-start gap-6">
          <button
            aria-current={overviewCurrent ? "true" : undefined}
            className={cn(
              railEntryVariants({
                state: overviewCurrent ? "current" : "idle",
              }),
              "grid gap-2.5 p-3",
            )}
            onClick={() => onSelect(OVERVIEW)}
            type="button"
          >
            <span
              className={cn("flex items-center gap-2 text-text-primary", {
                "font-semibold": overviewCurrent,
                "font-medium": !overviewCurrent,
              })}
            >
              <GanttChart aria-hidden="true" size={18} />
              Overview
            </span>
            <PlanStrip blocks={blocks} standings={standings} />
            {view.mode === "texts" && (
              <DetailLine detail={textsDetail(view.toWrite(OVERVIEW))} />
            )}
          </button>
          <RailGroup title="Blocks">
            {blocks.map((block, index) => {
              const section: EditorSection = {
                kind: "block",
                blockId: block.id,
              };

              return (
                <BlockEntry
                  blocks={blocks}
                  current={isSameSection(section, selected)}
                  details={detailsAt(index)}
                  index={index}
                  key={block.id}
                  onClick={() => onSelect(section)}
                  problem={flagged.has(block.id)}
                />
              );
            })}
            {structure && (
              <li>
                <Button
                  className="w-full justify-start has-[>svg]:px-4"
                  onClick={onAddBlock}
                  size="sm"
                  variant="ghost"
                >
                  <Plus aria-hidden="true" size={16} />
                  Add block
                </Button>
              </li>
            )}
          </RailGroup>
          {structure && (
            <RailGroup title="Nutrition">
              <NutritionEntry
                current={isSameSection(DAILY_TARGETS, selected)}
                label="Daily targets"
                onClick={() => onSelect(DAILY_TARGETS)}
              />
              <NutritionEntry
                current={isSameSection(MEAL_PLAN, selected)}
                label="Meal plan"
                onClick={() => onSelect(MEAL_PLAN)}
              />
            </RailGroup>
          )}
        </nav>
      </TabsContent>
    </Tabs>
  );
}
