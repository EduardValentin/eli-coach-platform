import { CalendarDay } from "./calendar-day";

const DAYS_PER_WEEK = 7;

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
};

export class PlanCalendar {
  private constructor(
    private readonly dayOne: CalendarDay,
    private readonly blockWeeks: readonly number[],
  ) {}

  static of(dayOne: CalendarDay, blockWeeks: readonly number[]): PlanCalendar {
    return new PlanCalendar(dayOne, [...blockWeeks]);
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

  weeks(): PlanWeek[] {
    return Array.from({ length: this.totalWeeks() }, (_, index) => {
      const weekOfPlan = index + 1;
      const firstDay = this.dayOne.addDays(index * DAYS_PER_WEEK);

      return {
        weekOfPlan,
        firstDay,
        lastDay: firstDay.addDays(DAYS_PER_WEEK - 1),
        ...this.blockOfWeek(weekOfPlan),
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
