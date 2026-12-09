import { CalendarDay } from "./calendar-day";
import { WEEKDAYS, type Weekday } from "./vocabulary";

const DAYS_PER_WEEK = 7;
/** A form covers the two weeks before it, as form days fall every 14 days. */
const FORM_INTERVAL_WEEKS = 2;
const FORM_INTERVAL_DAYS = FORM_INTERVAL_WEEKS * DAYS_PER_WEEK;
const DEFAULT_FORM_WEEKDAY: Weekday = "mon";

type PlanPosition =
  | { status: "before" }
  | { status: "ended" }
  | {
      status: "in-plan";
      blockIndex: number;
      weekOfBlock: number;
      weekOfPlan: number;
      totalWeeks: number;
    };

type BlockSpan = {
  firstWeek: number;
  lastWeek: number;
  firstDay: CalendarDay;
  lastDay: CalendarDay;
};

type PlanWeek = {
  weekOfPlan: number;
  firstDay: CalendarDay;
  lastDay: CalendarDay;
  blockIndex: number;
  weekOfBlock: number;
  formDay: CalendarDay | null;
};

export class PlanCalendar {
  static weeksCoveredByFormIn(weekOfPlan: number): number[] {
    return Array.from(
      { length: FORM_INTERVAL_WEEKS },
      (_, offset) => weekOfPlan - FORM_INTERVAL_WEEKS + offset,
    ).filter((week) => week >= 1);
  }

  private constructor(
    private readonly dayOne: CalendarDay,
    private readonly blockWeeks: readonly number[],
    private readonly formWeekday: Weekday,
  ) {}

  static of(
    dayOne: CalendarDay,
    blockWeeks: readonly number[],
    preferredWeekday: Weekday | null,
  ): PlanCalendar {
    return new PlanCalendar(
      dayOne,
      [...blockWeeks],
      preferredWeekday ?? DEFAULT_FORM_WEEKDAY,
    );
  }

  totalWeeks(): number {
    return this.blockWeeks.reduce((total, weeks) => total + weeks, 0);
  }

  blockSpan(blockIndex: number): BlockSpan {
    const weeksBefore = this.blockWeeks
      .slice(0, blockIndex)
      .reduce((total, weeks) => total + weeks, 0);
    const firstWeek = weeksBefore + 1;
    const lastWeek = weeksBefore + this.blockWeeks[blockIndex];

    return {
      firstWeek,
      lastWeek,
      firstDay: this.dayOne.addDays((firstWeek - 1) * DAYS_PER_WEEK),
      lastDay: this.dayOne.addDays(lastWeek * DAYS_PER_WEEK - 1),
    };
  }

  positionOn(day: CalendarDay): PlanPosition {
    const dayIndex = this.dayOne.daysUntil(day);
    if (dayIndex < 0) {
      return { status: "before" };
    }
    const weekOfPlan = Math.floor(dayIndex / DAYS_PER_WEEK) + 1;
    const totalWeeks = this.totalWeeks();
    if (weekOfPlan > totalWeeks) {
      return { status: "ended" };
    }

    return {
      status: "in-plan",
      ...this.blockOfWeek(weekOfPlan),
      weekOfPlan,
      totalWeeks,
    };
  }

  lastDay(): CalendarDay {
    return this.dayOne.addDays(this.totalWeeks() * DAYS_PER_WEEK - 1);
  }

  formDay(n: number): CalendarDay {
    const earliest = this.dayOne.addDays(FORM_INTERVAL_DAYS * n);
    const wait =
      (WEEKDAYS.indexOf(this.formWeekday) -
        WEEKDAYS.indexOf(earliest.weekday()) +
        DAYS_PER_WEEK) %
      DAYS_PER_WEEK;

    return earliest.addDays(wait);
  }

  nextFormDayOnOrAfter(day: CalendarDay): CalendarDay {
    let n = 1;
    while (this.formDay(n).compareTo(day) < 0) {
      n += 1;
    }

    return this.formDay(n);
  }

  formDaysUpTo(day: CalendarDay): CalendarDay[] {
    const formDays: CalendarDay[] = [];
    for (let n = 1; this.formDay(n).compareTo(day) <= 0; n += 1) {
      formDays.push(this.formDay(n));
    }

    return formDays;
  }

  weeks(): PlanWeek[] {
    const formDays = this.formDaysUpTo(this.lastDay());

    return Array.from({ length: this.totalWeeks() }, (_, index) => {
      const weekOfPlan = index + 1;
      const firstDay = this.dayOne.addDays(index * DAYS_PER_WEEK);
      const lastDay = firstDay.addDays(DAYS_PER_WEEK - 1);
      const formDay = formDays.find(
        (candidate) =>
          candidate.compareTo(firstDay) >= 0 &&
          candidate.compareTo(lastDay) <= 0,
      );

      return {
        weekOfPlan,
        firstDay,
        lastDay,
        ...this.blockOfWeek(weekOfPlan),
        formDay: formDay ?? null,
      };
    });
  }

  private blockOfWeek(weekOfPlan: number): {
    blockIndex: number;
    weekOfBlock: number;
  } {
    const blockIndex = this.blockWeeks.findIndex(
      (_, index) => weekOfPlan <= this.blockSpan(index).lastWeek,
    );

    return {
      blockIndex,
      weekOfBlock: weekOfPlan - this.blockSpan(blockIndex).firstWeek + 1,
    };
  }
}
