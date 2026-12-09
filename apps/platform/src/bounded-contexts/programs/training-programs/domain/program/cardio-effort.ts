import type {
  CardioSegment,
  CardioSession,
  RoundsSegment,
} from "./program-content";
import { CARDIO_INTENSITIES, type CardioIntensity } from "./vocabulary";

export class CardioEffort {
  static hasHardRounds(cardio: CardioSession): boolean {
    return cardio.segments.some(
      (segment) => segment.kind === "rounds" && segment.intensity === "hard",
    );
  }

  static isEasy(cardio: CardioSession): boolean {
    return cardio.segments.every(
      (segment) => segment.kind === "steady" && segment.intensity === "easy",
    );
  }

  /** The effort levels a cardio day uses: each segment's own, plus Easy for the easy time of intervals. */
  static intensitiesOf(sessions: readonly CardioSession[]): CardioIntensity[] {
    const used = new Set(
      sessions
        .flatMap((session) => session.segments)
        .flatMap((segment) =>
          CardioEffort.hasEasyTime(segment)
            ? [segment.intensity, "easy" as const]
            : [segment.intensity],
        ),
    );

    return CARDIO_INTENSITIES.filter((intensity) => used.has(intensity));
  }

  private static hasEasyTime(segment: CardioSegment): segment is RoundsSegment {
    return (
      segment.kind === "rounds" &&
      segment.items.length > 0 &&
      segment.easySeconds > 0
    );
  }
}
