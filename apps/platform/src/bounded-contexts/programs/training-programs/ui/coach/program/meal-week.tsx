import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";

import { cn } from "~/shared/design-system/lib";
import { Card } from "~/shared/design-system/primitives";

import {
  WEEKDAY_LABELS,
  WEEKDAYS,
  weekdayAbbreviation,
  type Meal,
  type MealPlan,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

/** The Day column's 4rem and at least 8.5rem per meal, 7rem from `sm`. */
const WEEK_MIN_WIDTH_CLASS =
  "min-w-[calc(4rem+var(--meal-count)*8.5rem)] sm:min-w-[calc(4rem+var(--meal-count)*7rem)]";

const DAY_COLUMN_CLASS =
  "sticky left-0 pr-2 pl-4 text-left text-sm font-semibold text-text-primary";

/** The Day column stays above the scroll area and would cover its focus ring, so the card draws the ring over both. */
const FOCUS_RING_CLASS =
  "relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:-outline-offset-2 after:outline-focus-ring has-focus-visible:after:outline-2";

const SCROLLING_WEEK = {
  "aria-label": "Week of meals",
  role: "region",
  tabIndex: 0,
};

function useWiderThanCard(): {
  scrollArea: RefObject<HTMLDivElement | null>;
  week: RefObject<HTMLTableElement | null>;
  isWider: boolean;
} {
  const scrollArea = useRef<HTMLDivElement>(null);
  const week = useRef<HTMLTableElement>(null);
  const [isWider, setIsWider] = useState(false);

  useLayoutEffect(() => {
    const area = scrollArea.current;
    if (!area || !week.current) return;
    const measure = () => setIsWider(area.scrollWidth > area.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    observer.observe(week.current);

    return () => observer.disconnect();
  }, []);

  return { scrollArea, week, isWider };
}

function MealHeader({ meal }: { meal: Meal }) {
  return (
    <th
      className="border-b border-border-subtle px-2 py-4 text-left align-top text-sm"
      scope="col"
    >
      <span className="block leading-snug font-semibold wrap-anywhere text-text-primary">
        {meal.name}
      </span>{" "}
      <span className="mt-1 block font-normal text-text-secondary tabular-nums">
        {meal.time}
      </span>
    </th>
  );
}

function DayRow({ day, meals }: { day: Weekday; meals: readonly Meal[] }) {
  const lineClass = cn({
    "border-b border-border-subtle": day !== WEEKDAYS.at(-1),
  });

  return (
    <tr className="h-14">
      <th
        className={cn(DAY_COLUMN_CLASS, "bg-surface-base", lineClass)}
        scope="row"
      >
        <span aria-hidden="true">{weekdayAbbreviation(day)}</span>
        <span className="sr-only">{WEEKDAY_LABELS[day]}</span>
      </th>
      {meals.map((meal) => (
        <td className={lineClass} key={meal.id} />
      ))}
    </tr>
  );
}

/** One column per meal and a row per day: the same meals serve all seven days. */
export function MealWeek({ mealPlan: { meals } }: { mealPlan: MealPlan }) {
  const { scrollArea, week, isWider } = useWiderThanCard();

  return (
    <Card className={cn("overflow-hidden", FOCUS_RING_CLASS)} variant="panel">
      <div
        className="overflow-x-auto rounded-[inherit]"
        data-focus-inset
        ref={scrollArea}
        {...(isWider ? SCROLLING_WEEK : {})}
      >
        <table
          className={cn(
            "w-full table-fixed border-separate border-spacing-0",
            WEEK_MIN_WIDTH_CLASS,
          )}
          ref={week}
          style={{ "--meal-count": meals.length } as CSSProperties}
        >
          <thead className="bg-surface-soft">
            <tr>
              <th
                className={cn(
                  DAY_COLUMN_CLASS,
                  "w-16 border-b border-border-subtle bg-surface-soft py-4",
                )}
                scope="col"
              >
                Day
              </th>
              {meals.map((meal) => (
                <MealHeader key={meal.id} meal={meal} />
              ))}
            </tr>
          </thead>
          <tbody>
            {WEEKDAYS.map((day) => (
              <DayRow day={day} key={day} meals={meals} />
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
