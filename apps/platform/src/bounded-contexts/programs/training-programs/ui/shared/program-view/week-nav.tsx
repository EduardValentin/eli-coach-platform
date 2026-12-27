import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import type { MouseEvent, RefObject } from "react";

import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { Badge, Button } from "~/shared/design-system/primitives";

import {
  SplitTemplate,
  type Block,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { BlockNumber } from "./block-number";
import { datedRangeText } from "./calendar-days";
import { InlineTextButton } from "./inline-text-button";
import { TargetsSummary } from "./targets-summary";
import { TextDisclosureTrigger } from "./text-disclosure";
import type { TextPart } from "./program-text";
import { type WeekView } from "./week-view";
import { planWeekText, weekOfBlockText } from "./week-wording";

export const WEEK_TEXTS = "block-and-split";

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
  return datedRangeText(days[0].date, days[days.length - 1].date);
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
    <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-text-primary">
      <span className="flex items-center gap-3">
        <BlockNumber block={week.block} index={week.blockIndex} size="xs" />
        {weekOfBlockText(week, "short")}
      </span>
      {week.calibration && <Badge tone="muted">Calibration week</Badge>}
    </p>
  );
}

type WeekArrowProps = {
  label: string;
  icon: LucideIcon;
  className: string;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
};

function WeekArrow({ label, icon: Icon, className, onClick }: WeekArrowProps) {
  return (
    <Button
      aria-label={label}
      className={cn("@day-names:size-(--size-control-sm)", className)}
      onClick={onClick}
      size="icon-md"
      variant="ghost"
    >
      <Icon aria-hidden="true" className="size-5" />
    </Button>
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
    if (arrow.isConnected) return;
    onFocusHeading();
  }

  return (
    <div className="grid grid-cols-1 gap-3 px-1">
      <div className="grid grid-cols-[var(--size-control-md)_minmax(0,1fr)_var(--size-control-md)] items-start @day-names:grid-cols-[var(--size-control-sm)_minmax(0,1fr)_var(--size-control-sm)]">
        {week.weekOfPlan > 1 && (
          <WeekArrow
            className="col-start-1"
            icon={ChevronLeft}
            label="Previous week"
            onClick={(event) => stepWeek(event, week.weekOfPlan - 1)}
          />
        )}
        <div className="col-start-2 grid justify-items-center text-center">
          <h2
            className={cn(
              WIDGET_TITLE_CLASS,
              "scroll-mt-(--portal-top-bar-clearance) outline-none",
            )}
            id={headingId}
            ref={headingRef}
            tabIndex={-1}
          >
            {planWeekText(week)}
          </h2>
          <p className="text-[0.8125rem]/5 text-text-secondary tabular-nums">
            {rangeOf(week)}
          </p>
          {awayFromCurrentWeek && (
            <InlineTextButton
              className="mt-1"
              leading="return"
              onClick={returnToCurrentWeek}
            >
              This week
            </InlineTextButton>
          )}
        </div>
        {week.weekOfPlan < week.totalWeeks && (
          <WeekArrow
            className="col-start-3"
            icon={ChevronRight}
            label="Next week"
            onClick={(event) => stepWeek(event, week.weekOfPlan + 1)}
          />
        )}
      </div>
      <div className="grid gap-2 px-1">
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
        {note && <p className="text-sm text-text-secondary">{note}</p>}
      </div>
    </div>
  );
}
