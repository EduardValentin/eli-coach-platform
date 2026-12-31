import {
  MealFilling,
  WEEKDAY_LABELS,
  WEEKDAYS,
  type MealPlan,
  type MealSlot,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { countedInEnglish } from "~/bounded-contexts/programs/training-programs/public/document-wording-grammar";

import { MealTotals } from "./meal-totals";
import { formatCalories } from "./target-figures";

export type CopySource =
  { kind: "meal"; slot: MealSlot } | { kind: "day"; day: Weekday };

export type OpenMealPanel =
  { kind: "meal"; slot: MealSlot } | { kind: "copy"; source: CopySource };

const LIST = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** What the coach reads while copying a meal or a day to other days. */
export class CopyWording {
  static dayTitle(day: Weekday): string {
    return `Copy ${WEEKDAY_LABELS[day]}`;
  }

  constructor(
    private readonly plan: MealPlan,
    private readonly source: CopySource,
  ) {}

  title(): string {
    if (this.source.kind === "day") {
      return CopyWording.dayTitle(this.source.day);
    }

    const { day, mealId } = this.source.slot;

    return `Copy ${WEEKDAY_LABELS[day]}’s ${this.mealInSentence(mealId)}`;
  }

  summary(): string {
    const { day, macros } =
      this.source.kind === "day"
        ? {
            day: this.source.day,
            macros: MealTotals.ofDay(this.plan, this.source.day),
          }
        : {
            day: this.source.slot.day,
            macros: MealTotals.ofMeal(
              MealFilling.itemsOf(this.plan, this.source.slot),
            ),
          };

    return `${this.heldOn(day)} · ${formatCalories(macros.kcal)} kcal`;
  }

  heldOn(day: Weekday): string {
    if (!this.isHeldOn(day)) return "Empty";
    if (this.source.kind === "day") return this.mealCountOn(day);

    const { mealId } = this.source.slot;

    return MealFilling.itemsOf(this.plan, { day, mealId })
      .map((item) => item.name)
      .join(" + ");
  }

  replacement(days: readonly Weekday[]): string | null {
    const replaced = CopyWording.inWeekOrder(days).filter((day) =>
      this.isHeldOn(day),
    );
    if (replaced.length === 0) return null;

    if (this.source.kind === "meal") {
      const names = replaced.map((day) => `${WEEKDAY_LABELS[day]}’s`);
      const meal = this.mealInSentence(this.source.slot.mealId);

      return `${LIST.format(names)} ${meal} will be replaced.`;
    }

    const counts = replaced.map(
      (day) => `${WEEKDAY_LABELS[day]}’s ${this.mealCountOn(day)}`,
    );
    const sentence = `${LIST.format(counts)} will be replaced.`;
    if (!this.emptiesAMealOn(replaced, this.source.day)) return sentence;

    return `${sentence} Meals that are empty on ${WEEKDAY_LABELS[this.source.day]} will be left empty.`;
  }

  button(days: readonly Weekday[]): string {
    const what =
      this.source.kind === "day"
        ? "day"
        : this.mealInSentence(this.source.slot.mealId);
    if (days.length === 0) return `Copy ${what}`;

    return `Copy ${what} to ${countedInEnglish(days.length, "day")}`;
  }

  copied(days: readonly Weekday[]): string {
    const what =
      this.source.kind === "day"
        ? WEEKDAY_LABELS[this.source.day]
        : this.mealName(this.source.slot.mealId);
    const targets = CopyWording.inWeekOrder(days).map(
      (day) => WEEKDAY_LABELS[day],
    );

    return `${what} copied to ${LIST.format(targets)}`;
  }

  private isHeldOn(day: Weekday): boolean {
    if (this.source.kind === "day") {
      return MealFilling.mealsHeldOn(this.plan, day).length > 0;
    }

    const { mealId } = this.source.slot;

    return MealFilling.itemsOf(this.plan, { day, mealId }).length > 0;
  }

  private mealCountOn(day: Weekday): string {
    return countedInEnglish(
      MealFilling.mealsHeldOn(this.plan, day).length,
      "meal",
    );
  }

  private emptiesAMealOn(days: Weekday[], sourceDay: Weekday): boolean {
    const onSource = MealFilling.mealsHeldOn(this.plan, sourceDay);

    return days.some((day) =>
      MealFilling.mealsHeldOn(this.plan, day).some(
        (meal) => !onSource.includes(meal),
      ),
    );
  }

  private mealName(mealId: string): string {
    return this.plan.meals.find((meal) => meal.id === mealId)?.name ?? "";
  }

  private mealInSentence(mealId: string): string {
    const name = this.mealName(mealId);
    const second = name.charAt(1);
    if (second !== second.toLowerCase()) return name;

    return name.charAt(0).toLowerCase() + name.slice(1);
  }

  private static inWeekOrder(days: readonly Weekday[]): Weekday[] {
    return WEEKDAYS.filter((day) => days.includes(day));
  }
}
