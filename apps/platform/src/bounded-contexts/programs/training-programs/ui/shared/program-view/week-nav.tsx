import { ChevronLeft, ChevronRight } from "lucide-react";
import type { MouseEvent, RefObject } from "react";

import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { Badge, Button } from "~/shared/design-system/primitives";

import {
  SplitTemplate,
  type Block,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { BlockNumber } from "./block-number";
import { dayRangeText } from "./calendar-days";
import { InlineTextButton } from "./inline-text-button";
import { TargetsSummary } from "./targets-summary";
import { TextDisclosureTrigger } from "./text-disclosure";
import type { TextPart } from "./program-text";
import { type WeekView } from "./week-view";
import { weekOfBlockText, weekOfPlanText } from "./week-wording";

export const WEEK_TEXTS = "block-and-split";

const SUPPORTING_TEXT_CLASS = "text-sm text-text-secondary";

type WeekNavProps = {
  week: WeekView;
  currentWeekOfPlan: number;
  headingId: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  note: string | null;
  texts: readonly TextPart[];
  onChange: (weekOfPlan: number) => void;
  onFocusHeading: () => void;
};

function splitLabel(block: Block): string {
  return block.split.name || SplitTemplate.of(block.split.shape).label;
}

function rangeOf({ days }: WeekView): string {
  return dayRangeText(days[0].date, days[days.length - 1].date);
}

function dailyStepsText(block: Block): string {
  return block.dailySteps.toLocaleString("en-US");
}

function SplitName({
  week,
  texts,
}: {
  week: WeekView;
  texts: readonly TextPart[];
}) {
  if (texts.length === 0) {
    return (
      <span className="text-sm text-text-primary">
        {splitLabel(week.block)}
      </span>
    );
  }

  return (
    <TextDisclosureTrigger value={WEEK_TEXTS}>
      {splitLabel(week.block)}
    </TextDisclosureTrigger>
  );
}

function BlockLine({ week }: { week: WeekView }) {
  return (
    <p
      className={cn(
        SUPPORTING_TEXT_CLASS,
        "flex flex-wrap items-center gap-x-3 gap-y-2",
      )}
    >
      <span className="flex items-center gap-2">
        <BlockNumber block={week.block} index={week.blockIndex} size="xs" />
        <span className="@max-3xl:hidden">{weekOfBlockText(week, "long")}</span>
        <span className="@3xl:hidden">{weekOfBlockText(week, "short")}</span>
      </span>
      {week.calibration && <Badge tone="muted">Calibration week</Badge>}
    </p>
  );
}

export function WeekNav({
  week,
  currentWeekOfPlan,
  headingId,
  headingRef,
  note,
  texts,
  onChange,
  onFocusHeading,
}: WeekNavProps) {
  const awayFromCurrentWeek = week.weekOfPlan !== currentWeekOfPlan;

  function returnToCurrentWeek() {
    onChange(currentWeekOfPlan);
    onFocusHeading();
  }

  function stepWeek(event: MouseEvent<HTMLButtonElement>, weekOfPlan: number) {
    const arrow = event.currentTarget;
    onChange(weekOfPlan);
    if (arrow.isConnected && !arrow.disabled) return;
    onFocusHeading();
  }

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3">
        <div className="grid gap-0.5">
          <h2
            className={cn(
              WIDGET_TITLE_CLASS,
              "scroll-mt-(--portal-top-bar-clearance) outline-none",
            )}
            id={headingId}
            ref={headingRef}
            tabIndex={-1}
          >
            {weekOfPlanText(week)}
          </h2>
          <div
            className={cn(
              SUPPORTING_TEXT_CLASS,
              "flex flex-wrap items-center gap-x-4 gap-y-3",
            )}
          >
            <p className="tabular-nums">{rangeOf(week)}</p>
            {awayFromCurrentWeek && (
              <InlineTextButton leading="return" onClick={returnToCurrentWeek}>
                This week
              </InlineTextButton>
            )}
          </div>
        </div>
        <div className="flex items-center gap-4">
          <Button
            aria-label="Previous week"
            disabled={week.weekOfPlan === 1}
            onClick={(event) => stepWeek(event, week.weekOfPlan - 1)}
            size="icon-sm"
            variant="ghost"
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
          </Button>
          <Button
            aria-label="Next week"
            disabled={week.weekOfPlan === week.totalWeeks}
            onClick={(event) => stepWeek(event, week.weekOfPlan + 1)}
            size="icon-sm"
            variant="ghost"
          >
            <ChevronRight aria-hidden="true" className="size-5" />
          </Button>
        </div>
      </div>
      <div className="grid gap-2">
        <BlockLine week={week} />
        {week.isWritten && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <SplitName texts={texts} week={week} />
            <TargetsSummary
              items={[
                { term: "Daily steps", value: dailyStepsText(week.block) },
              ]}
              size="sm"
            />
          </div>
        )}
        {note && <p className={SUPPORTING_TEXT_CLASS}>{note}</p>}
      </div>
    </div>
  );
}
