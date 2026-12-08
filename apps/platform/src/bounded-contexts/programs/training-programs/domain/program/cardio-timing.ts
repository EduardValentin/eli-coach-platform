import type {
  CardioIntensity,
  CardioSegment,
  CardioSession,
  RoundsItem,
  RoundsSegment,
} from "./program-content";

const SECONDS_PER_REP = 3;
const SECONDS_PER_MINUTE = 60;
const INTENSITY_ORDER: readonly CardioIntensity[] = [
  "easy",
  "moderate",
  "hard",
];

export class CardioTiming {
  static segmentMinutes(segment: CardioSegment): number {
    return CardioTiming.minutesOf(CardioTiming.segmentSeconds(segment));
  }

  /** The session sums seconds before it rounds, so two short segments do not each round up. */
  static sessionMinutes(cardio: CardioSession): number {
    const seconds = cardio.segments.reduce(
      (total, segment) => total + CardioTiming.segmentSeconds(segment),
      0,
    );

    return CardioTiming.minutesOf(seconds);
  }

  /** The effort levels a cardio day uses: each segment's own, plus Easy for the easy time of intervals. */
  static intensitiesOf(sessions: readonly CardioSession[]): CardioIntensity[] {
    const used = new Set(
      sessions
        .flatMap((session) => session.segments)
        .flatMap((segment) =>
          CardioTiming.hasEasyTime(segment)
            ? [segment.intensity, "easy" as const]
            : [segment.intensity],
        ),
    );

    return INTENSITY_ORDER.filter((intensity) => used.has(intensity));
  }

  private static hasEasyTime(segment: CardioSegment): segment is RoundsSegment {
    return (
      segment.kind === "rounds" &&
      segment.items.length > 0 &&
      segment.easySeconds > 0
    );
  }

  private static minutesOf(seconds: number): number {
    return Math.round(seconds / SECONDS_PER_MINUTE);
  }

  private static itemSeconds(item: RoundsItem): number {
    return item.workSeconds ?? (item.reps ?? 0) * SECONDS_PER_REP;
  }

  private static segmentSeconds(segment: CardioSegment): number {
    if (segment.kind === "steady") return segment.minutes * SECONDS_PER_MINUTE;
    const work = segment.items.reduce(
      (total, item) => total + CardioTiming.itemSeconds(item),
      0,
    );
    const easy = segment.easySeconds * segment.items.length;
    const rest =
      segment.restBetweenRoundsSeconds * Math.max(0, segment.rounds - 1);

    return (work + easy) * segment.rounds + rest;
  }
}
