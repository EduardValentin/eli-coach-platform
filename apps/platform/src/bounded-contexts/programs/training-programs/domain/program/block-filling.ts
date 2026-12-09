import { BlockCalendar } from "./block-calendar";
import type { Block, CardioSegment, Session } from "./program-content";
import { WEEKDAYS } from "./vocabulary";

export class BlockFilling {
  static filledSessionCount(block: Block): number {
    return block.sessions.filter(BlockFilling.hasExercises).length;
  }

  static isWritten(block: Block): boolean {
    return BlockFilling.scheduledSessions(block).some(
      BlockFilling.hasExercises,
    );
  }

  static hasScheduledSessionWithoutExercise(block: Block): boolean {
    return BlockFilling.scheduledSessions(block).some(
      (session) => !BlockFilling.hasExercises(session),
    );
  }

  static hasEmptyCardioDay(block: Block): boolean {
    return WEEKDAYS.some((day) => {
      const plan = BlockCalendar.planOn(block, day);

      return (
        plan?.kind === "cardio" &&
        (plan.cardio.segments.length === 0 ||
          plan.cardio.segments.some(BlockFilling.segmentNamesNoExercise))
      );
    });
  }

  static segmentNamesNoExercise(segment: CardioSegment): boolean {
    return segment.kind === "steady"
      ? segment.exerciseId === ""
      : segment.items.every((item) => item.exerciseId === "");
  }

  private static scheduledSessions(block: Block): Session[] {
    return WEEKDAYS.flatMap((day) => {
      const plan = BlockCalendar.planOn(block, day);

      return plan?.kind === "session" ? [plan.session] : [];
    });
  }

  private static hasExercises(session: Session): boolean {
    return session.rows.some((row) => row.exerciseId !== "");
  }
}
