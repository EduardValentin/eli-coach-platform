import { ArrowDown, ArrowUp, Check, Copy, Plus } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";

import { cn } from "~/shared/design-system/lib";
import { Card, IconActionButton } from "~/shared/design-system/primitives";

import { MACRO_TILE_TONE } from "~/bounded-contexts/programs/nutrition-library/public/nutrition-visuals";
import {
  DailyTargetsCalculation,
  MealFilling,
  MealTotals,
  PhaseExtras,
  WEEKDAY_LABELS,
  WEEKDAYS,
  weekdayAbbreviation,
  type DailyTargets,
  type Macro,
  type Meal,
  type MealPlan,
  type MealSlot,
  type PhaseExtra,
  type PlacedItem,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { formatCalories } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";

import { CopyWording } from "./copy-wording";
import { readDay, type DayReading } from "./meal-totals";
import type { PhaseWeek } from "./phase-week";

const WEEK_MIN_WIDTH_CLASS =
  "min-w-[calc(3.5rem+var(--meal-count)*8.5rem+var(--totals-width))] sm:min-w-[calc(3.5rem+var(--meal-count)*5.25rem+var(--totals-width))]";
const TOTALS_WIDTH = "16.75rem";
const TOTALS_WIDTH_WITH_DIFFERENCE = "20.25rem";
const TOTALS_WIDTH_IN_PHASE = "18.5rem";

const DAY_COLUMN_CLASS =
  "sticky left-0 pr-1 pl-4 text-left text-sm font-semibold text-text-primary";

/** The Day column stays above the scroll area and would cover its focus ring, so the card draws the ring over both. */
const FOCUS_RING_CLASS =
  "relative after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:-outline-offset-2 after:outline-focus-ring has-[>:focus-visible]:after:outline-2";

/** The cell button fills its box by percentage. Chrome and Safari need a set height for that; in Firefox a set height keeps the row from growing with a long name. */
const MEAL_CELL_BOX_CLASS = "h-22 p-1 supports-[-moz-appearance:none]:h-full";

/** Black, and just inside the magenta border when the cell is also the open one. */
const OPEN_CELL_FOCUS_CLASS = "[--focus-ring-offset:-3px]!";

const MACRO_FILLS = {
  "tint-red": "bg-tint-red-soft",
  "tint-blue": "bg-tint-blue-soft",
  "tint-amber": "bg-tint-amber-soft",
} as const;

const MACRO_COLUMNS = [
  { macro: "protein", total: "protein", label: "Protein" },
  { macro: "carbs", total: "carb", label: "Carbs" },
  { macro: "fat", total: "fat", label: "Fat" },
] as const;

const SCROLLING_WEEK = {
  "aria-label": "Week of meals",
  role: "region",
  tabIndex: 0,
};

/** The day's row header, which takes the focus when the day itself is what the coach is shown. */
export function dayHeaderOf(day: Weekday): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-day-header="${day}"]`);
}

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
      className="border-b border-border-subtle py-4 pr-1 pl-2.25 text-left align-top text-sm"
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

function TotalHeader({
  label,
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<"th"> & { label: string }) {
  return (
    <th
      className={cn(
        "border-b border-border-subtle py-4 text-center align-middle text-caption font-semibold text-text-primary uppercase",
        className,
      )}
      scope="col"
      {...props}
    >
      {label}
      {children}
    </th>
  );
}

function TargetFigure({ children }: { children: ReactNode }) {
  return (
    <>
      {" "}
      <div className="mt-1.5 normal-case">{children}</div>
    </>
  );
}

type MacroFigureProps = {
  tone: keyof typeof MACRO_FILLS;
  weightClass: string;
  children: ReactNode;
};

function MacroFigure({ tone, weightClass, children }: MacroFigureProps) {
  return (
    <div
      className={cn(
        "flex h-7 w-full items-center justify-center gap-px rounded-field text-sm whitespace-nowrap text-text-primary tabular-nums",
        MACRO_FILLS[tone],
        weightClass,
      )}
    >
      {children}
    </div>
  );
}

function MacroMarkArrow({ mark }: { mark: DayReading["macroMarks"][Macro] }) {
  if (mark === null) return null;
  const Arrow = mark === "above" ? ArrowUp : ArrowDown;

  return (
    <>
      <Arrow aria-hidden="true" size={14} />{" "}
      <span className="sr-only">{`${mark} target`}</span>
    </>
  );
}

function CalorieDifference({
  difference,
  finished,
}: {
  difference: number;
  finished: boolean;
}) {
  const className = cn(
    "flex items-center justify-center gap-0.5 text-sm tabular-nums",
    {
      "font-semibold": finished,
      "font-normal text-text-secondary": !finished,
      "text-brand-primary": finished && difference > 0,
      "text-text-primary": finished && difference < 0,
      "text-brand-secondary": finished && difference === 0,
    },
  );
  const kcal = formatCalories(Math.abs(difference));

  if (difference === 0) {
    return (
      <div className={className}>
        {finished && <Check aria-hidden="true" size={16} />}
        <span>{kcal}</span>
        {finished && (
          <>
            {" "}
            <span className="sr-only">on target</span>
          </>
        )}
      </div>
    );
  }

  return (
    <div className={className}>
      <span aria-hidden="true">{`${difference > 0 ? "+" : "\u2212"}${kcal}`}</span>
      <span className="sr-only">
        {`${kcal} kcal ${difference > 0 ? "over" : "under"} target`}
      </span>
    </div>
  );
}

function foodNames(items: readonly PlacedItem[]): string {
  return items.map((item) => item.name).join(" + ");
}

function MealFood({
  items,
  nameClass,
}: {
  items: readonly PlacedItem[];
  nameClass: string;
}) {
  return (
    <>
      <span
        className={cn(
          "line-clamp-3 text-sm leading-tight font-medium wrap-anywhere",
          nameClass,
        )}
      >
        {foodNames(items)}
      </span>{" "}
      <span className="mt-0.5 text-sm whitespace-nowrap text-text-secondary tabular-nums">
        {`${formatCalories(MealTotals.ofMeal(items).kcal)} kcal`}
      </span>
    </>
  );
}

type MealCellProps = {
  day: Weekday;
  meal: Meal;
  mealPlan: MealPlan;
  isOpen: boolean;
  onOpenMeal: (slot: MealSlot) => void;
};

function MealCell({ day, meal, mealPlan, isOpen, onOpenMeal }: MealCellProps) {
  const cell = useRef<HTMLButtonElement>(null);
  const slot: MealSlot = { day, mealId: meal.id };
  const items = MealFilling.itemsOf(mealPlan, slot);
  const names = items.map((item) => item.name);
  const kcal = `${formatCalories(MealTotals.ofMeal(items).kcal)} kcal`;
  const place = `${WEEKDAY_LABELS[day]}, ${meal.name}`;
  const isEmpty = items.length === 0;

  useEffect(() => {
    if (!isOpen) return;
    cell.current?.scrollIntoView({
      behavior: "instant",
      block: "nearest",
      inline: "nearest",
    });
  }, [isOpen]);

  return (
    <button
      aria-current={isOpen ? "true" : undefined}
      aria-label={
        isEmpty
          ? `${place}, empty, add recipe or food`
          : `${place}: ${[...names, kcal].join(", ")}`
      }
      className={cn(
        "flex h-full min-h-20 w-full flex-col justify-center rounded-compact border px-1 py-1.5",
        {
          "items-center": isEmpty,
          "items-start text-left": !isEmpty,
          "border-dashed border-divider bg-surface-page hover:border-brand-primary hover:bg-surface-brand-soft":
            isEmpty && !isOpen,
          "border-transparent hover:bg-surface-quiet": !isEmpty && !isOpen,
          "border-brand-primary bg-surface-brand-soft inset-ring inset-ring-brand-primary":
            isOpen,
          [OPEN_CELL_FOCUS_CLASS]: isOpen,
        },
      )}
      data-day={day}
      data-focus-inset
      data-meal-cell
      data-meal-id={meal.id}
      onClick={() => onOpenMeal(slot)}
      ref={cell}
      type="button"
    >
      {isEmpty ? (
        <Plus aria-hidden="true" className="text-brand-primary" size={16} />
      ) : (
        <MealFood
          items={items}
          nameClass={isOpen ? "text-brand-primary" : "text-text-primary"}
        />
      )}
    </button>
  );
}

/** The phase's filled extras that follow this meal: each belongs to the latest meal not later than it, or to the first. */
function extrasAfter(
  meal: Meal,
  mealPlan: MealPlan,
  { phase, takesExtras }: PhaseWeek,
): PhaseExtra[] {
  if (!takesExtras) return [];
  const { meals } = mealPlan;

  return PhaseExtras.filledOf(mealPlan, phase).filter(({ time }) => {
    const place =
      meals.filter((other) => other.time <= time).at(-1) ?? meals[0];

    return place.id === meal.id;
  });
}

type PhaseMealCellProps = {
  day: Weekday;
  meal: Meal;
  mealPlan: MealPlan;
  phaseWeek: PhaseWeek;
};

function PhaseMealCell({ day, meal, mealPlan, phaseWeek }: PhaseMealCellProps) {
  const items = MealFilling.itemsOf(mealPlan, { day, mealId: meal.id });
  const extras = extrasAfter(meal, mealPlan, phaseWeek);

  return (
    <div className="flex min-h-20 flex-col justify-center border border-transparent px-1 py-1.5">
      {items.length === 0 ? (
        <span className="text-sm text-text-secondary">
          <span aria-hidden="true">—</span>
          <span className="sr-only">Empty</span>
        </span>
      ) : (
        <MealFood items={items} nameClass="text-text-primary" />
      )}
      {extras.length > 0 && (
        <ul className="mt-1 grid gap-0.5">
          {extras.map((extra) => (
            <li
              className="line-clamp-2 text-xs wrap-anywhere text-brand-primary"
              key={extra.id}
            >
              <span className="sr-only">{`${extra.name}, ${extra.time}:`}</span>{" "}
              <span aria-hidden="true">+ </span>
              {foodNames(extra.items)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type CopyDayButtonProps = {
  day: Weekday;
  isCopied: boolean;
  onCopyDay: (day: Weekday) => void;
};

function CopyDayButton({ day, isCopied, onCopyDay }: CopyDayButtonProps) {
  return (
    <IconActionButton
      aria-current={isCopied ? "true" : undefined}
      className="mx-auto flex hit-area-end"
      data-copy-day={day}
      data-focus-inset
      hint="Copy day"
      icon={Copy}
      label={CopyWording.dayTitle(day)}
      onClick={() => onCopyDay(day)}
    />
  );
}

type MealWeekProps = {
  mealPlan: MealPlan;
  dailyTargets: DailyTargets | undefined;
  openMeal: MealSlot | null;
  onOpenMeal: (slot: MealSlot) => void;
  copiedDay: Weekday | null;
  onCopyDay: (day: Weekday) => void;
  /** Null in the base week, the only week whose meals can be changed. */
  phaseWeek: PhaseWeek | null;
};

function DayRow({
  day,
  mealPlan,
  dailyTargets,
  openMeal,
  onOpenMeal,
  copiedDay,
  onCopyDay,
  phaseWeek,
}: MealWeekProps & { day: Weekday }) {
  const { totals, finished, calorieDifference, macroMarks } = readDay(
    mealPlan,
    day,
    {
      targets: dailyTargets,
      extrasOf: phaseWeek?.takesExtras ? phaseWeek.phase : null,
    },
  );
  const lineClass = cn({
    "border-b border-border-subtle": day !== WEEKDAYS.at(-1),
  });
  const isCopied = copiedDay === day;
  const holdsFood = MealFilling.mealsHeldOn(mealPlan, day).length > 0;
  const differenceId = useId();

  return (
    <tr
      className={cn("h-22 has-[th:focus]:bg-surface-brand-soft", {
        "bg-surface-brand-soft": isCopied,
      })}
    >
      <th
        aria-describedby={calorieDifference === null ? undefined : differenceId}
        className={cn(
          DAY_COLUMN_CLASS,
          "focus:bg-surface-brand-soft",
          {
            "bg-surface-base": !isCopied,
            "bg-surface-brand-soft": isCopied,
          },
          lineClass,
        )}
        data-day-header={day}
        data-focus-inset
        data-focus-ring
        scope="row"
        tabIndex={-1}
      >
        <span aria-hidden="true">{weekdayAbbreviation(day)}</span>
        <span className="sr-only">{WEEKDAY_LABELS[day]}</span>
      </th>
      {mealPlan.meals.map((meal) =>
        phaseWeek ? (
          <td className={cn("p-1", lineClass)} key={meal.id}>
            <PhaseMealCell
              day={day}
              meal={meal}
              mealPlan={mealPlan}
              phaseWeek={phaseWeek}
            />
          </td>
        ) : (
          <td className={cn(MEAL_CELL_BOX_CLASS, lineClass)} key={meal.id}>
            <MealCell
              day={day}
              isOpen={openMeal?.day === day && openMeal.mealId === meal.id}
              meal={meal}
              mealPlan={mealPlan}
              onOpenMeal={onOpenMeal}
            />
          </td>
        ),
      )}
      {calorieDifference !== null && (
        <td className={lineClass} id={differenceId}>
          <CalorieDifference
            difference={calorieDifference}
            finished={finished}
          />
        </td>
      )}
      <td
        className={cn(
          "text-center text-sm font-medium text-text-primary tabular-nums",
          lineClass,
        )}
      >
        {formatCalories(totals.kcal)}
      </td>
      {MACRO_COLUMNS.map(({ macro, total }) => (
        <td
          className={cn(
            "px-0.5",
            { "pr-2.5": phaseWeek && macro === "fat" },
            lineClass,
          )}
          key={macro}
        >
          <MacroFigure tone={MACRO_TILE_TONE[total]} weightClass="font-medium">
            {`${totals[total]}g`}
            <MacroMarkArrow mark={macroMarks[macro]} />
          </MacroFigure>
        </td>
      ))}
      {!phaseWeek && (
        <td className={lineClass}>
          {holdsFood && (
            <CopyDayButton
              day={day}
              isCopied={isCopied}
              onCopyDay={onCopyDay}
            />
          )}
        </td>
      )}
    </tr>
  );
}

function TotalHeaders({
  dailyTargets,
  phaseWeek,
}: Pick<MealWeekProps, "dailyTargets" | "phaseWeek">) {
  const dailyCalories = dailyTargets?.dailyCalories ?? null;
  const macroTargets =
    dailyTargets && dailyCalories !== null
      ? DailyTargetsCalculation.amountsOf(dailyTargets)
      : null;

  return (
    <>
      {dailyCalories !== null && (
        <TotalHeader
          aria-label="Calories over or under target"
          className="w-14"
          label="kcal ±"
        />
      )}
      <TotalHeader className="w-13" label="kcal">
        {dailyCalories !== null && (
          <TargetFigure>
            <div className="flex h-7 items-center justify-center text-sm font-semibold tabular-nums">
              {formatCalories(dailyCalories)}
            </div>
          </TargetFigure>
        )}
      </TotalHeader>
      {MACRO_COLUMNS.map(({ macro, total, label }) => (
        <TotalHeader
          className={cn("w-15 px-0.5", {
            "w-17 pr-2.5": phaseWeek && macro === "fat",
          })}
          key={macro}
          label={label}
        >
          {macroTargets && (
            <TargetFigure>
              <MacroFigure
                tone={MACRO_TILE_TONE[total]}
                weightClass="font-semibold"
              >
                {`${macroTargets[macro].grams}g`}
              </MacroFigure>
            </TargetFigure>
          )}
        </TotalHeader>
      ))}
    </>
  );
}

export function MealWeek(props: MealWeekProps) {
  const {
    mealPlan: { meals },
    dailyTargets,
    phaseWeek,
  } = props;
  const { scrollArea, week, isWider } = useWiderThanCard();
  const hasDailyCalories = (dailyTargets?.dailyCalories ?? null) !== null;
  const baseTotalsWidth = hasDailyCalories
    ? TOTALS_WIDTH_WITH_DIFFERENCE
    : TOTALS_WIDTH;

  return (
    <Card className={cn("overflow-hidden", FOCUS_RING_CLASS)} variant="panel">
      <div
        className="relative scroll-pl-14 overflow-x-auto rounded-[inherit]"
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
          style={
            {
              "--meal-count": meals.length,
              "--totals-width": phaseWeek
                ? TOTALS_WIDTH_IN_PHASE
                : baseTotalsWidth,
            } as CSSProperties
          }
        >
          <thead className="bg-surface-soft">
            <tr>
              <th
                className={cn(
                  DAY_COLUMN_CLASS,
                  "w-14 border-b border-border-subtle bg-surface-soft py-4",
                )}
                scope="col"
              >
                Day
              </th>
              {meals.map((meal) => (
                <MealHeader key={meal.id} meal={meal} />
              ))}
              <TotalHeaders dailyTargets={dailyTargets} phaseWeek={phaseWeek} />
              {!phaseWeek && (
                <th className="w-9 border-b border-border-subtle" scope="col">
                  <span className="sr-only">Copy day</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {WEEKDAYS.map((day) => (
              <DayRow {...props} day={day} key={day} />
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
