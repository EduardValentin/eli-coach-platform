import type { CardioPresetKind } from "./cardio-presets";
import { CardioPresets } from "./cardio-presets";
import type { LibraryExercise } from "./library-exercise";
import type {
  CardioSegment,
  CardioSession,
  RoundsItem,
  RoundsSegment,
  SteadySegment,
} from "./program-content";
import type { SegmentKind } from "./vocabulary";

type CardioEditingOptions = {
  newId: () => string;
  libraryExercises: readonly LibraryExercise[];
};

/** Every edit a coach makes to a cardio session. Each returns a new session, or the one it was given when nothing changes. */
export class CardioEditing {
  private readonly presets: CardioPresets;

  constructor(private readonly options: CardioEditingOptions) {
    this.presets = new CardioPresets(options);
  }

  applyPreset(cardio: CardioSession, kind: CardioPresetKind): CardioSession {
    const preset = this.presets.sessionFor(kind);

    return { ...cardio, name: preset.name, segments: preset.segments };
  }

  addSegment(cardio: CardioSession, kind: SegmentKind): CardioSession {
    const segment: CardioSegment =
      kind === "steady"
        ? this.presets.newSteadySegment(this.presets.defaultSteadyExerciseId())
        : this.presets.newRoundsSegment();

    return CardioEditing.withSegments(cardio, [...cardio.segments, segment]);
  }

  addSteady(cardio: CardioSession, exerciseId: string): CardioSession {
    return CardioEditing.withSegments(cardio, [
      ...cardio.segments,
      this.presets.newSteadySegment(exerciseId),
    ]);
  }

  replaceExercise(
    cardio: CardioSession,
    segmentId: string,
    exerciseId: string,
  ): CardioSession {
    return CardioEditing.mapSteady(cardio, segmentId, (segment) => ({
      ...segment,
      exerciseId,
    }));
  }

  changeSegment(cardio: CardioSession, segment: CardioSegment): CardioSession {
    return CardioEditing.mapSegment(cardio, segment.id, () => segment);
  }

  moveUp(cardio: CardioSession, segmentId: string): CardioSession {
    return CardioEditing.withSegments(
      cardio,
      CardioEditing.movedEarlier(cardio.segments, segmentId),
    );
  }

  moveDown(cardio: CardioSession, segmentId: string): CardioSession {
    return CardioEditing.withSegments(
      cardio,
      CardioEditing.movedLater(cardio.segments, segmentId),
    );
  }

  moveBefore(
    cardio: CardioSession,
    segmentId: string,
    beforeSegmentId: string,
  ): CardioSession {
    const moving = cardio.segments.find((other) => other.id === segmentId);
    if (!moving || segmentId === beforeSegmentId) return cardio;

    const rest = cardio.segments.filter((other) => other.id !== segmentId);
    const before = rest.findIndex((other) => other.id === beforeSegmentId);
    if (before < 0) return cardio;

    return CardioEditing.withSegments(cardio, [
      ...rest.slice(0, before),
      moving,
      ...rest.slice(before),
    ]);
  }

  remove(cardio: CardioSession, segmentId: string): CardioSession {
    return CardioEditing.withSegments(
      cardio,
      cardio.segments.filter((other) => other.id !== segmentId),
    );
  }

  clear(cardio: CardioSession): CardioSession {
    return CardioEditing.withSegments(cardio, []);
  }

  addRoundsItem(
    cardio: CardioSession,
    segmentId: string,
    exerciseId: string,
  ): CardioSession {
    const item = this.presets.newRoundsItem(exerciseId);

    return CardioEditing.mapRounds(cardio, segmentId, (segment) => ({
      ...segment,
      items: [...segment.items, item],
    }));
  }

  changeRoundsItem(
    cardio: CardioSession,
    segmentId: string,
    item: RoundsItem,
  ): CardioSession {
    return CardioEditing.mapRounds(cardio, segmentId, (segment) => ({
      ...segment,
      items: segment.items.map((other) =>
        other.id === item.id ? item : other,
      ),
    }));
  }

  moveRoundsItemUp(
    cardio: CardioSession,
    segmentId: string,
    itemId: string,
  ): CardioSession {
    return CardioEditing.mapRounds(cardio, segmentId, (segment) =>
      CardioEditing.withItems(
        segment,
        CardioEditing.movedEarlier(segment.items, itemId),
      ),
    );
  }

  moveRoundsItemDown(
    cardio: CardioSession,
    segmentId: string,
    itemId: string,
  ): CardioSession {
    return CardioEditing.mapRounds(cardio, segmentId, (segment) =>
      CardioEditing.withItems(
        segment,
        CardioEditing.movedLater(segment.items, itemId),
      ),
    );
  }

  removeRoundsItem(
    cardio: CardioSession,
    segmentId: string,
    itemId: string,
  ): CardioSession {
    return CardioEditing.mapRounds(cardio, segmentId, (segment) => ({
      ...segment,
      items: segment.items.filter((other) => other.id !== itemId),
    }));
  }

  private static withSegments(
    cardio: CardioSession,
    segments: CardioSegment[],
  ): CardioSession {
    const unchanged =
      segments.length === cardio.segments.length &&
      segments.every((segment, index) => segment === cardio.segments[index]);

    return unchanged ? cardio : { ...cardio, segments };
  }

  private static mapSegment(
    cardio: CardioSession,
    segmentId: string,
    change: (segment: CardioSegment) => CardioSegment,
  ): CardioSession {
    return CardioEditing.withSegments(
      cardio,
      cardio.segments.map((segment) =>
        segment.id === segmentId ? change(segment) : segment,
      ),
    );
  }

  private static mapSteady(
    cardio: CardioSession,
    segmentId: string,
    change: (segment: SteadySegment) => SteadySegment,
  ): CardioSession {
    return CardioEditing.mapSegment(cardio, segmentId, (segment) =>
      segment.kind === "steady" ? change(segment) : segment,
    );
  }

  private static mapRounds(
    cardio: CardioSession,
    segmentId: string,
    change: (segment: RoundsSegment) => RoundsSegment,
  ): CardioSession {
    return CardioEditing.mapSegment(cardio, segmentId, (segment) =>
      segment.kind === "rounds" ? change(segment) : segment,
    );
  }

  private static movedEarlier<Value extends { id: string }>(
    values: Value[],
    id: string,
  ): Value[] {
    const index = values.findIndex((other) => other.id === id);

    return CardioEditing.swappedAt(values, index, index - 1);
  }

  private static movedLater<Value extends { id: string }>(
    values: Value[],
    id: string,
  ): Value[] {
    const index = values.findIndex((other) => other.id === id);

    return CardioEditing.swappedAt(values, index, index + 1);
  }

  private static swappedAt<Value>(
    values: Value[],
    index: number,
    target: number,
  ): Value[] {
    if (index < 0 || target < 0 || target >= values.length) return values;

    const next = [...values];
    [next[index], next[target]] = [next[target], next[index]];

    return next;
  }

  private static withItems(
    segment: RoundsSegment,
    items: RoundsItem[],
  ): RoundsSegment {
    return items === segment.items ? segment : { ...segment, items };
  }
}
