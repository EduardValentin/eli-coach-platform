import { TabsList, TabsTrigger } from "~/shared/design-system/tabs";
import { cn } from "~/shared/design-system/lib";

import { DayCell, dayCellVariants } from "./day-cell";
import type { WeekDay } from "./week-view";

type WeekRailTabsProps = {
  label: string;
  days: readonly WeekDay[];
};

const JOINED_CELL_CLASS =
  "not-first:-ml-px not-first:w-[calc(100%+1px)] first:rounded-l-control last:rounded-r-control";

/** The week's seven days as one joined strip, which names each day where the strip itself has room. */
export function WeekRailTabs({ label, days }: WeekRailTabsProps) {
  return (
    <div className="@container isolate">
      <TabsList aria-label={label} className="grid-cols-7">
        {days.map((day) => (
          <TabsTrigger
            aria-current={day.isToday ? "date" : undefined}
            className={cn(
              dayCellVariants({ variant: "rail", kind: day.plan.kind }),
              JOINED_CELL_CLASS,
            )}
            data-focus-inset
            key={day.weekday}
            value={day.weekday}
          >
            <DayCell day={day} />
          </TabsTrigger>
        ))}
      </TabsList>
    </div>
  );
}
