import { TabsList, TabsTrigger } from "~/shared/design-system/tabs";
import { cn } from "~/shared/design-system/lib";

import { DayCell, dayCellVariants } from "./day-cell";
import type { WeekDay } from "./week-view";

/** `narrow-rows` wraps a narrow rail into rows of four, for days that show their date; `one-row` keeps all seven side by side. */
type WeekRailWrap = "narrow-rows" | "one-row";

type WeekRailTabsProps = {
  label: string;
  days: readonly WeekDay[];
  wrap?: WeekRailWrap;
};

const TOUCHING_CELL_CLASS =
  "not-first:-ml-px not-first:w-[calc(100%+1px)] @3xl:not-first:ml-0 @3xl:not-first:w-full";

const WRAPPING_CELL_CLASS =
  "@max-rail-wrap:rounded-control @max-rail-wrap:not-first:ml-0 @max-rail-wrap:not-first:w-full";

export function WeekRailTabs({
  label,
  days,
  wrap = "one-row",
}: WeekRailTabsProps) {
  const wraps = wrap === "narrow-rows";

  return (
    <TabsList
      aria-label={label}
      className={cn("grid-cols-7 @3xl:gap-2", {
        "@max-rail-wrap:grid-cols-4 @max-rail-wrap:gap-2": wraps,
      })}
    >
      {days.map((day) => (
        <TabsTrigger
          aria-current={day.isToday ? "date" : undefined}
          className={cn(
            dayCellVariants({ variant: "rail", kind: day.plan.kind }),
            TOUCHING_CELL_CLASS,
            { [WRAPPING_CELL_CLASS]: wraps },
          )}
          key={day.weekday}
          value={day.weekday}
        >
          <DayCell day={day} />
        </TabsTrigger>
      ))}
    </TabsList>
  );
}
