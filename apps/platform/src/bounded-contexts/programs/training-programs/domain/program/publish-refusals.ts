import { BlockFilling } from "./block-filling";
import type { CalendarDay } from "./calendar-day";
import { PlanCalendar } from "./plan-calendar";
import { PlanSequence } from "./plan-sequence";
import type { PlaceRefusal } from "./plan-under-way";
import type { Block } from "./program-content";
import type { Weekday } from "./vocabulary";

const COMING_SESSIONS_MIN_DAYS = 14;

export type PublishSchedule = {
  dayOne: CalendarDay;
  today: CalendarDay;
  checkInWeekday: Weekday | null;
};

export type PublishRefusal =
  | { code: "no-blocks" }
  | {
      code:
        | "foundation-not-first"
        | "starts-with-deload"
        | "consecutive-deloads"
        | "sessions-without-exercises"
        | "empty-cardio-day";
      blockId: string;
    }
  | PlaceRefusal;

export class PublishRefusals {
  static contentOf(
    blocks: readonly Block[],
    schedule: PublishSchedule,
  ): PublishRefusal[] {
    if (blocks.length === 0) {
      return [{ code: "no-blocks" }];
    }

    return [
      ...PlanSequence.problemsOf(blocks),
      ...PublishRefusals.neededBlocks(blocks, schedule).flatMap(
        PublishRefusals.emptyDayRefusalsOf,
      ),
    ];
  }

  static startDateOf(
    today: CalendarDay,
    startDay: CalendarDay | null,
  ): { code: "start-date-not-reached" } | null {
    if (startDay !== null && today.compareTo(startDay) < 0) {
      return { code: "start-date-not-reached" };
    }

    return null;
  }

  private static neededBlocks(
    blocks: readonly Block[],
    { dayOne, today, checkInWeekday }: PublishSchedule,
  ): Block[] {
    const calendar = PlanCalendar.of(
      dayOne,
      blocks.map((block) => block.weeks),
      checkInWeekday,
    );
    const nextCheckIn = calendar.nextFormDayOnOrAfter(today.addDays(1));
    const floor = today.addDays(COMING_SESSIONS_MIN_DAYS);
    const lastNeededDay =
      nextCheckIn.compareTo(floor) > 0 ? nextCheckIn : floor;

    return blocks.filter((_, index) => {
      const span = calendar.blockSpan(index);

      return (
        span.firstDay.compareTo(lastNeededDay) <= 0 &&
        span.lastDay.compareTo(today) >= 0
      );
    });
  }

  private static emptyDayRefusalsOf(block: Block): PublishRefusal[] {
    return [
      ...(BlockFilling.hasScheduledSessionWithoutExercise(block)
        ? [{ code: "sessions-without-exercises" as const, blockId: block.id }]
        : []),
      ...(BlockFilling.hasEmptyCardioDay(block)
        ? [{ code: "empty-cardio-day" as const, blockId: block.id }]
        : []),
    ];
  }
}
