import type {
  CardioSegment,
  CardioSession,
  RoundsItem,
} from "./program-content";

const SECONDS_PER_REP = 3;
const SECONDS_PER_MINUTE = 60;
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
