import type { Block, CardioSession, Session } from "./program-content";
import type { Weekday } from "./vocabulary";

export type PlannedTraining =
  | { kind: "session"; session: Session }
  | { kind: "cardio"; cardio: CardioSession };

export class BlockCalendar {
  static planOn(block: Block, weekday: Weekday): PlannedTraining | undefined {
    const entry = block.calendar[weekday];
    if (entry.kind === "session") {
      const session = block.sessions.find(({ id }) => id === entry.sessionId);

      return session && { kind: "session", session };
    }
    if (entry.kind === "cardio") {
      const cardio = block.cardioSessions.find(
        ({ id }) => id === entry.cardioId,
      );

      return cardio && { kind: "cardio", cardio };
    }

    return undefined;
  }

  static idOf(plan: PlannedTraining): string {
    return plan.kind === "cardio" ? plan.cardio.id : plan.session.id;
  }
}
