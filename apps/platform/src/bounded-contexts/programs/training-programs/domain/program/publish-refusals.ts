import { BlockFilling } from "./block-filling";
import type { CalendarDay } from "./calendar-day";
import { PlanSequence } from "./plan-sequence";
import type { Block } from "./program-content";

const LAST_CHECKED_START_WEEK = 3;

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
    };

export class PublishRefusals {
  static contentOf(blocks: readonly Block[]): PublishRefusal[] {
    if (blocks.length === 0) {
      return [{ code: "no-blocks" }];
    }

    return [
      ...PlanSequence.problemsOf(blocks),
      ...PublishRefusals.neededBlocks(blocks).flatMap(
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

  private static neededBlocks(blocks: readonly Block[]): Block[] {
    let weeksBefore = 0;

    return blocks.filter((block) => {
      const beginsInWeek = weeksBefore + 1;
      weeksBefore += block.weeks;

      return beginsInWeek <= LAST_CHECKED_START_WEEK;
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
