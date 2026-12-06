import { cn } from "~/shared/design-system/lib";
import { Fragment, type ReactNode } from "react";

import {
  BLOCK_TYPE_LABELS,
  type BlockType,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { BLOCK_RULE, BlockNumber } from "./block-number";
import { useContainerWidthRem } from "./use-container-width-rem";

const ROW_CELL_MIN_REM = 3.5;

export const BLOCK_SOFT: Record<BlockType, string> = {
  foundation: "bg-training-foundation-soft",
  hypertrophy: "bg-training-hypertrophy-soft",
  strength: "bg-training-strength-soft",
  deload: "bg-training-deload-soft",
};

export type TimelineLayout = "row" | "stacked";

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
  span: readonly string[];
};

function BlockHead({ block, index, layout, span }: BlockHeadProps) {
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
          className="basis-full text-sm text-text-secondary tabular-nums"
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

export function weeksText(weeks: number): string {
  return `${weeks} weeks`;
}

type TimelineBlocksProps<Week extends { weekOfPlan: number }> = {
  blocks: readonly TimelineBlock[];
  byBlock: readonly (readonly Week[])[];
  layout: TimelineLayout;
  currentBlock: number | null;
  spanOf: (blockIndex: number) => readonly string[];
  renderWeek: (week: Week) => ReactNode;
};

export function TimelineBlocks<Week extends { weekOfPlan: number }>({
  blocks,
  byBlock,
  layout,
  currentBlock,
  spanOf,
  renderWeek,
}: TimelineBlocksProps<Week>) {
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
            className={cn({ "flex flex-col": layout === "row" })}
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
              span={spanOf(index)}
            />
            <ol
              aria-label={`${BLOCK_TYPE_LABELS[block.type]} weeks`}
              className={cn("grid gap-1", {
                "grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-1.5":
                  layout === "stacked",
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
