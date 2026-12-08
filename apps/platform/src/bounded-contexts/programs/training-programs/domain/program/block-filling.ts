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
      const entry = block.calendar[day];
      if (entry.kind !== "cardio") {
        return false;
      }
      const cardio = block.cardioSessions.find(
        (candidate) => candidate.id === entry.cardioId,
      );

      return (
        cardio !== undefined &&
        (cardio.segments.length === 0 ||
          cardio.segments.some(BlockFilling.segmentNamesNoExercise))
      );
    });
  }

  static segmentNamesNoExercise(segment: CardioSegment): boolean {
    return segment.kind === "steady"
      ? segment.exerciseId === ""
      : segment.items.every((item) => item.exerciseId === "");
  }

  private static scheduledSessions(block: Block): Session[] {
    const scheduledIds = new Set(
      WEEKDAYS.flatMap((day) => {
        const entry = block.calendar[day];

        return entry.kind === "session" ? [entry.sessionId] : [];
      }),
    );

    return block.sessions.filter((session) => scheduledIds.has(session.id));
  }

  private static hasExercises(session: Session): boolean {
    return session.rows.some((row) => row.exerciseId !== "");
  }
}
