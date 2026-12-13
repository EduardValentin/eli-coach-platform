import { cn } from "~/shared/design-system/lib";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/shared/design-system/primitives";

import { useId, useState } from "react";

import {
  BLOCK_TYPE_LABELS,
  BLOCK_TYPES,
  BlockEditing,
  type Block,
  type BlockStanding,
  type BlockType,
  type ClientLevel,
  type LibraryExercise,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import {
  dayRangeText,
  longDayMonthText,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { weeksText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/plan-weeks";
import type { BlockPlace } from "./plan-standings";

import { blockEditing } from "./builder-editing";
import { useEditorAnnouncer } from "./editor-announcer";
import { restoredExercisesText } from "./restored-weeks";

export const STARTED_BLOCK_REASON =
  "A block that has started stays in the plan.";
export const ENDED_BLOCK_REASON = "A block that has ended can’t be changed.";

type Upcoming = Extract<BlockStanding, { status: "upcoming" }>;
type Current = Extract<BlockStanding, { status: "current" }>;
type Ended = Extract<BlockStanding, { status: "ended" }>;

export function hasStarted(standing: BlockStanding | undefined): boolean {
  return standing !== undefined && standing.status !== "upcoming";
}

export function endedText(standing: Ended): string {
  return `ended ${longDayMonthText(standing.lastDay)}`;
}

export function endedReason(firstName: string, standing: Ended): string {
  return `This block ended ${longDayMonthText(standing.lastDay)}. ${firstName} has trained it, so it can’t be changed.`;
}

/** A block held shorter than the weeks she has run reads "week 4", since "week 4 of 2" reads as a bug; its refusal sits beside it. */
export function currentWeekText(block: Block, standing: Current): string {
  if (standing.weeksRun > block.weeks) return `week ${standing.weeksRun}`;

  return block.weeks === 1
    ? "this week"
    : `week ${standing.weeksRun} of ${block.weeks}`;
}

/** A block added after the plan ran out starts in the past; she would join it part way through. */
export function landingWeekOf(standing: BlockStanding): number | null {
  return standing.status === "upcoming" &&
    standing.landingWeek !== null &&
    standing.landingWeek > 1
    ? standing.landingWeek
    : null;
}

export function landingText(clientName: string, landingWeek: number): string {
  return `${clientName} would start in week ${landingWeek}`;
}

export function startsText(standing: Upcoming): string {
  return `starts ${longDayMonthText(standing.firstDay)}`;
}

export function fromText(standing: Upcoming): string {
  return `from ${longDayMonthText(standing.firstDay)}`;
}

export function shortSpanText(standing: Upcoming): string {
  return dayRangeText(standing.firstDay, standing.lastDay);
}

export function longSpanText(standing: Upcoming): string {
  return `${longDayMonthText(standing.firstDay)}–${longDayMonthText(standing.lastDay)}`;
}

export function blockProgress(
  block: Block,
  standing: BlockStanding,
): string | null {
  if (standing.status === "ended") return endedText(standing);
  if (standing.status === "current") return currentWeekText(block, standing);

  return null;
}

/** The type control of a block: turning the block she is in into a Deload is refused once more than one week of it has run. */
export function useBlockTypeChoice(
  place: BlockPlace | undefined,
  onChange: (type: BlockType) => void,
) {
  const [problem, setProblem] = useState<string | null>(null);
  const problemId = useId();

  function choose(type: BlockType) {
    setProblem(null);
    if (type === "deload" && place?.refusesDeload) {
      setProblem(
        `This block has already run ${weeksText(place.weeksFloor ?? 0)}. A Deload lasts one week.`,
      );
      return;
    }
    onChange(type);
  }

  return {
    problem: problem ? { id: problemId, text: problem } : null,
    choose,
  };
}

type TypeChangeSetup = {
  level: ClientLevel;
  libraryExercises: readonly LibraryExercise[];
};

/** The block at `index` with a new type, announcing how many exercises it gave weeks back to the sets they start from. */
export function useBlockTypeChange({
  level,
  libraryExercises,
}: TypeChangeSetup) {
  const announce = useEditorAnnouncer();

  return (blocks: readonly Block[], index: number, type: BlockType): Block => {
    const block = blocks[index];
    const next = blockEditing.blockWithType(block, type, {
      previous: blocks[index - 1],
      level,
      libraryExercises,
    });
    const restored = restoredExercisesText(
      BlockEditing.restoredRowCount(block, next),
    );
    if (restored) announce(restored);

    return next;
  };
}

export function filledSessionsText(filled: number, total: number): string {
  return `${filled} of ${total} sessions`;
}

type BlockTypeSelectProps = {
  value: BlockType;
  label: string;
  appearance: "title" | "field";
  problemId?: string;
  onChange: (type: BlockType) => void;
};

function isBlockType(value: string): value is BlockType {
  return (BLOCK_TYPES as readonly string[]).includes(value);
}

export function BlockTypeSelect({
  value,
  label,
  appearance,
  problemId,
  onChange,
}: BlockTypeSelectProps) {
  return (
    <Select
      onValueChange={(next) => {
        if (isBlockType(next)) onChange(next);
      }}
      value={value}
    >
      <SelectTrigger
        aria-describedby={problemId}
        aria-invalid={problemId ? true : undefined}
        aria-label={label}
        className={cn({
          "w-auto min-w-0 bg-transparent px-2 text-left text-lg font-semibold whitespace-normal text-text-primary shadow-none hover:bg-surface-quiet md:text-lg [&>span:first-child]:line-clamp-2 [&>span:first-child]:whitespace-normal":
            appearance === "title",
          "w-full min-w-0 @3xl:w-auto @3xl:min-w-40": appearance === "field",
        })}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {BLOCK_TYPES.map((type) => (
          <SelectItem key={type} value={type}>
            {BLOCK_TYPE_LABELS[type]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
