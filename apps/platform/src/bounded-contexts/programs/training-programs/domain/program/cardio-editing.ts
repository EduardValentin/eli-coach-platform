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

export type SegmentKind = CardioSegment["kind"];

type CardioEditingOptions = {
  newId: () => string;
  libraryExercises: readonly LibraryExercise[];
};

const NEW_STEADY_MINUTES = 10;
const NEW_ITEM_REPS = 12;
const NEW_ITEM_SECONDS = 30;
const NEW_REST_SECONDS = 60;
const NEW_ROUNDS = 3;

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
        ? this.steadyOf(this.presets.defaultSteadyExerciseId())
        : this.newRounds();

    return CardioEditing.withSegments(cardio, [...cardio.segments, segment]);
  }

  addSteady(cardio: CardioSession, exerciseId: string): CardioSession {
    return CardioEditing.withSegments(cardio, [
      ...cardio.segments,
      this.steadyOf(exerciseId),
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
      CardioEditing.swapped(cardio.segments, segmentId, -1),
    );
  }

  moveDown(cardio: CardioSession, segmentId: string): CardioSession {
    return CardioEditing.withSegments(
      cardio,
      CardioEditing.swapped(cardio.segments, segmentId, 1),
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
    const item = this.newItem(exerciseId);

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
    return this.moveRoundsItem(cardio, segmentId, itemId, -1);
  }

  moveRoundsItemDown(
    cardio: CardioSession,
    segmentId: string,
    itemId: string,
  ): CardioSession {
    return this.moveRoundsItem(cardio, segmentId, itemId, 1);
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

  private moveRoundsItem(
    cardio: CardioSession,
    segmentId: string,
    itemId: string,
    step: number,
  ): CardioSession {
    return CardioEditing.mapRounds(cardio, segmentId, (segment) => {
      const items = CardioEditing.swapped(segment.items, itemId, step);

      return items === segment.items ? segment : { ...segment, items };
    });
  }

  private steadyOf(exerciseId: string): SteadySegment {
    return {
      id: this.options.newId(),
      kind: "steady",
      exerciseId,
      minutes: NEW_STEADY_MINUTES,
      intensity: "moderate",
    };
  }

  private newRounds(): RoundsSegment {
    return {
      id: this.options.newId(),
      kind: "rounds",
      items: [],
      easySeconds: 0,
      restBetweenRoundsSeconds: NEW_REST_SECONDS,
      rounds: NEW_ROUNDS,
      intensity: "hard",
    };
  }

  private newItem(exerciseId: string): RoundsItem {
    const exercise = this.options.libraryExercises.find(
      (other) => other.id === exerciseId,
    );
    const id = this.options.newId();

    return exercise?.unit === "time"
      ? { id, exerciseId, workSeconds: NEW_ITEM_SECONDS }
      : { id, exerciseId, reps: NEW_ITEM_REPS };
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

  private static swapped<Value extends { id: string }>(
    values: Value[],
    id: string,
    step: number,
  ): Value[] {
    const index = values.findIndex((other) => other.id === id);
    const target = index + step;
    if (index < 0 || target < 0 || target >= values.length) return values;

    const next = [...values];
    [next[index], next[target]] = [next[target], next[index]];

    return next;
  }
}
