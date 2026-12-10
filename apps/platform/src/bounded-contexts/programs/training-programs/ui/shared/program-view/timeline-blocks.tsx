import { cn } from "~/shared/design-system/lib";
import {
  Fragment,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import {
  BLOCK_TYPE_LABELS,
  type BlockType,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { BLOCK_RULE, BlockNumber } from "./block-number";
import { useContainerWidthRem } from "./use-container-width-rem";

const ROW_CELL_MIN_REM = 3.5;

export const NO_DATE = "\u00a0";

export const BLOCK_SOFT: Record<BlockType, string> = {
  foundation: "bg-training-foundation-soft",
  hypertrophy: "bg-training-hypertrophy-soft",
  strength: "bg-training-strength-soft",
  deload: "bg-training-deload-soft",
};

export type TimelineLayout = "row" | "stacked";

/** A calendar dates every week by its start; a timeline that chooses weeks dates only its check-in weeks, so its cells can stack. */
type WeekDating = "start" | "check-in";

/** Where a block's span sits against its name. */
type HeadMeta = "beside" | "below";

export function useTimelineLayout(weeks: number) {
  const { ref, widthRem } = useContainerWidthRem<HTMLDivElement>();
  const fitsRow = widthRem > 0 && widthRem / weeks >= ROW_CELL_MIN_REM;
  const layout: TimelineLayout = fitsRow ? "row" : "stacked";

  return { ref, layout };
}

type TimelineBlock = { id: string; type: BlockType; weeks: number };

type BlockHeadProps = {
  block: TimelineBlock;
  index: number;
  layout: TimelineLayout;
  meta: HeadMeta;
  span: readonly string[];
};

function BlockHead({ block, index, layout, meta, span }: BlockHeadProps) {
  return (
    <div
      className={cn("flex flex-wrap items-center gap-x-2 gap-y-0.5 pb-2", {
        "border-t-3 pt-2": layout === "row",
        [BLOCK_RULE[block.type]]: layout === "row",
      })}
      data-parity="plan-block-head"
    >
      <span className="flex min-w-0 items-center gap-2 whitespace-nowrap">
        <BlockNumber block={block} index={index} size="xs" />
        <span
          className={cn("min-w-0 font-semibold text-text-primary", {
            "text-sm": layout === "row",
            "text-base": layout === "stacked",
          })}
        >
          {BLOCK_TYPE_LABELS[block.type]}
        </span>
      </span>
      {span.length > 0 && (
        <span
          className={cn("text-sm text-text-secondary tabular-nums", {
            "basis-full": meta === "below",
            "ml-auto text-right": meta === "beside",
          })}
          data-parity="plan-block-span"
        >
          {span.map((part, partIndex) => (
            <Fragment key={part}>
              {partIndex > 0 && " · "}
              <span className="whitespace-nowrap">{part}</span>
            </Fragment>
          ))}
        </span>
      )}
    </div>
  );
}

function weekReachedByKey(
  key: string,
  week: number,
  total: number,
): number | null {
  if (key === "ArrowRight") return Math.min(week + 1, total);
  if (key === "ArrowLeft") return Math.max(week - 1, 1);
  if (key === "Home") return 1;

  return key === "End" ? total : null;
}

/** The toolbar's roving focus: one week in the tab order, the arrow keys, Home and End move between the weeks. */
export function useWeekToolbar<Cell extends HTMLElement>(
  totalWeeks: number,
  initialWeek: number,
) {
  const [tabWeek, setTabWeek] = useState(initialWeek);
  const cells = useRef(new Map<number, Cell>());

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const week = Number((event.target as HTMLElement).dataset.week);
    if (!week) return;
    const next = weekReachedByKey(event.key, week, totalWeeks);
    if (next === null) return;
    event.preventDefault();
    cells.current.get(next)?.focus();
  }

  function cellRef(weekOfPlan: number) {
    return (element: Cell | null) => {
      if (element) cells.current.set(weekOfPlan, element);
      else cells.current.delete(weekOfPlan);
    };
  }

  return {
    onKeyDown,
    cellRef,
    cellOf: (weekOfPlan: number) => cells.current.get(weekOfPlan),
    isTabStop: (weekOfPlan: number) => tabWeek === weekOfPlan,
    holdTabStop: setTabWeek,
  };
}

type TimelineBlocksProps<Week extends { weekOfPlan: number }> = {
  blocks: readonly TimelineBlock[];
  byBlock: readonly (readonly Week[])[];
  layout: TimelineLayout;
  dating?: WeekDating;
  currentBlock: number | null;
  spanOf: (blockIndex: number) => readonly string[];
  renderWeek: (week: Week) => ReactNode;
};

export function TimelineBlocks<Week extends { weekOfPlan: number }>({
  blocks,
  byBlock,
  layout,
  dating = "start",
  currentBlock,
  spanOf,
  renderWeek,
}: TimelineBlocksProps<Week>) {
  const face: TimelineLayout = dating === "start" ? "row" : layout;
  const meta: HeadMeta =
    layout === "row" || dating === "start" ? "below" : "beside";

  return (
    <ol
      aria-label="Plan blocks"
      className={cn({
        "flex gap-1": layout === "row",
        "grid gap-4": layout === "stacked",
      })}
    >
      {byBlock.map((weeks, index) => {
        const block = blocks[index];

        return (
          <li
            aria-current={currentBlock === index ? "step" : undefined}
            className={cn({
              "min-w-0": meta === "beside",
              "flex flex-col": layout === "row",
            })}
            data-parity="plan-block"
            key={block.id}
            style={
              layout === "row"
                ? { flexGrow: block.weeks, flexBasis: 0 }
                : undefined
            }
          >
            <BlockHead
              block={block}
              index={index}
              layout={layout}
              meta={meta}
              span={spanOf(index)}
            />
            <ol
              aria-label={`${BLOCK_TYPE_LABELS[block.type]} weeks`}
              className={cn("grid gap-1", {
                "grid-cols-[repeat(auto-fill,minmax(3rem,1fr))]":
                  layout === "stacked" && face === "stacked",
                "grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-1.5":
                  layout === "stacked" && face === "row",
                "mt-auto": layout === "row",
              })}
              style={
                layout === "row"
                  ? {
                      gridTemplateColumns: `repeat(${block.weeks}, minmax(0, 1fr))`,
                    }
                  : undefined
              }
            >
              {weeks.map((week) => (
                <li
                  className="grid"
                  data-parity="plan-week-item"
                  key={week.weekOfPlan}
                >
                  {renderWeek(week)}
                </li>
              ))}
            </ol>
          </li>
        );
      })}
    </ol>
  );
}
