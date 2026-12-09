import { BlockCalendar } from "./block-calendar";
import { CardioEffort } from "./cardio-effort";
import type { LibraryExercise, Muscle } from "./library-exercise";
import type { Block, ExerciseRow, Session } from "./program-content";
import { SessionTiming } from "./session-timing";
import {
  WEEKDAYS,
  type ClientLevel,
  type Slot,
  type Weekday,
} from "./vocabulary";

export type PublishWarning =
  | { code: "loading-weeks-without-deload"; blockId: string; limit: number }
  | { code: "strength-for-beginner" }
  | { code: "large-muscle-on-one-day"; blockId: string; muscleGroup: string }
  | {
      code: "hard-days-in-a-row";
      blockId: string;
      days: readonly [Weekday, Weekday];
    }
  | {
      code: "hard-rounds-before-heavy-legs";
      blockId: string;
      sessionName: string;
    }
  | { code: "too-many-hard-rounds"; blockId: string; limit: number }
  | {
      code: "superset-same-muscle";
      blockId: string;
      sessionId: string;
      sessionName: string;
    }
  | {
      code: "session-over-target";
      blockId: string;
      sessionId: string;
      sessionName: string;
      minutes: number;
    };

type PublishWarningContext = {
  level: ClientLevel;
  exercisesById: ReadonlyMap<string, LibraryExercise>;
};

type ExercisesById = PublishWarningContext["exercisesById"];

const LOADING_WEEK_LIMITS: Record<ClientLevel, number> = {
  beginner: 10,
  intermediate: 6,
  advanced: 5,
};
const MOST_HARD_ROUNDS_SESSIONS = 2;
const LARGE_MUSCLE_GROUPS: readonly {
  name: string;
  muscles: readonly Muscle[];
}[] = [
  { name: "Chest", muscles: ["Chest"] },
  { name: "Back", muscles: ["Upper back", "Lats"] },
  { name: "Shoulders", muscles: ["Shoulders"] },
  { name: "Glutes", muscles: ["Glutes"] },
  { name: "Quadriceps", muscles: ["Quadriceps"] },
  { name: "Hamstrings", muscles: ["Hamstrings"] },
];
const HEAVY_LEG_MUSCLES: readonly Muscle[] = [
  "Glutes",
  "Quadriceps",
  "Hamstrings",
];
const MAIN_LIFT_SLOT: Slot = "A";

export class PublishWarnings {
  static of(
    blocks: readonly Block[],
    context: PublishWarningContext,
  ): PublishWarning[] {
    return PublishWarnings.listedOnce([
      ...PublishWarnings.loadingWeeksWithoutDeload(blocks, context.level),
      ...PublishWarnings.strengthForBeginner(blocks, context.level),
      ...blocks.flatMap((block) =>
        PublishWarnings.blockWarnings(block, context),
      ),
    ]);
  }

  /** What a warning says, without where it opens: the same sentence in two blocks is one warning. */
  static identityOf(warning: PublishWarning): string {
    switch (warning.code) {
      case "loading-weeks-without-deload":
        return `${warning.code}:${warning.limit}`;
      case "strength-for-beginner":
        return warning.code;
      case "large-muscle-on-one-day":
        return `${warning.code}:${warning.muscleGroup}`;
      case "hard-days-in-a-row":
        return `${warning.code}:${warning.days.join(",")}`;
      case "hard-rounds-before-heavy-legs":
        return `${warning.code}:${warning.sessionName}`;
      case "too-many-hard-rounds":
        return `${warning.code}:${warning.limit}`;
      case "superset-same-muscle":
        return `${warning.code}:${warning.sessionName}`;
      case "session-over-target":
        return `${warning.code}:${warning.sessionName}:${warning.minutes}`;
    }
  }

  private static blockWarnings(
    block: Block,
    context: PublishWarningContext,
  ): PublishWarning[] {
    return [
      ...PublishWarnings.musclesOnOneDay(block, context.exercisesById),
      ...WEEKDAYS.flatMap((day) => [
        ...PublishWarnings.hardDaysInARow(block, day),
        ...PublishWarnings.hardRoundsBeforeHeavyLegs(
          block,
          day,
          context.exercisesById,
        ),
      ]),
      ...PublishWarnings.tooManyHardRounds(block),
      ...block.sessions.flatMap((session) => [
        ...PublishWarnings.supersetOnSameMuscle(
          block,
          session,
          context.exercisesById,
        ),
        ...PublishWarnings.overTarget(block, session, context),
      ]),
    ];
  }

  private static loadingWeeksWithoutDeload(
    blocks: readonly Block[],
    level: ClientLevel,
  ): PublishWarning[] {
    const limit = LOADING_WEEK_LIMITS[level];
    const pastLimit = PublishWarnings.firstBlockPastLoadingLimit(blocks, limit);
    if (pastLimit === undefined) return [];

    return [
      {
        code: "loading-weeks-without-deload",
        blockId: pastLimit.id,
        limit,
      },
    ];
  }

  private static firstBlockPastLoadingLimit(
    blocks: readonly Block[],
    limit: number,
  ): Block | undefined {
    let loadingWeeks = 0;
    for (const block of blocks) {
      if (block.type === "deload") loadingWeeks = 0;
      if (block.type === "hypertrophy" || block.type === "strength") {
        loadingWeeks += block.weeks;
      }
      if (loadingWeeks > limit) return block;
    }

    return undefined;
  }

  private static strengthForBeginner(
    blocks: readonly Block[],
    level: ClientLevel,
  ): PublishWarning[] {
    if (level !== "beginner") return [];
    if (!blocks.some((block) => block.type === "strength")) return [];

    return [{ code: "strength-for-beginner" }];
  }

  private static musclesOnOneDay(
    block: Block,
    exercisesById: ExercisesById,
  ): PublishWarning[] {
    const sessionsOnDays = WEEKDAYS.flatMap((day) => {
      const plan = BlockCalendar.planOn(block, day);

      return plan?.kind === "session" ? [plan.session] : [];
    });

    return LARGE_MUSCLE_GROUPS.filter(
      (group) =>
        sessionsOnDays.filter((session) =>
          session.rows.some((row) =>
            PublishWarnings.works(row, group.muscles, exercisesById),
          ),
        ).length === 1,
    ).map((group) => ({
      code: "large-muscle-on-one-day",
      blockId: block.id,
      muscleGroup: group.name,
    }));
  }

  private static hardDaysInARow(block: Block, day: Weekday): PublishWarning[] {
    const following = PublishWarnings.dayAfter(day);
    if (!PublishWarnings.isHardDay(block, day)) return [];
    if (!PublishWarnings.isHardDay(block, following)) return [];

    return [
      {
        code: "hard-days-in-a-row",
        blockId: block.id,
        days: [day, following],
      },
    ];
  }

  private static hardRoundsBeforeHeavyLegs(
    block: Block,
    day: Weekday,
    exercisesById: ExercisesById,
  ): PublishWarning[] {
    const plan = BlockCalendar.planOn(block, day);
    const next = BlockCalendar.planOn(block, PublishWarnings.dayAfter(day));
    if (plan?.kind !== "cardio" || next?.kind !== "session") return [];
    if (!CardioEffort.hasHardRounds(plan.cardio)) return [];
    const isHeavyLegs = next.session.rows.some(
      (row) =>
        row.slot === MAIN_LIFT_SLOT &&
        PublishWarnings.works(row, HEAVY_LEG_MUSCLES, exercisesById),
    );
    if (!isHeavyLegs) return [];

    return [
      {
        code: "hard-rounds-before-heavy-legs",
        blockId: block.id,
        sessionName: next.session.name,
      },
    ];
  }

  private static tooManyHardRounds(block: Block): PublishWarning[] {
    const onCalendar = WEEKDAYS.flatMap((day) => {
      const plan = BlockCalendar.planOn(block, day);

      return plan?.kind === "cardio" ? [plan.cardio] : [];
    });
    const hardRounds = new Set(onCalendar.filter(CardioEffort.hasHardRounds));
    if (hardRounds.size <= MOST_HARD_ROUNDS_SESSIONS) return [];

    return [
      {
        code: "too-many-hard-rounds",
        blockId: block.id,
        limit: MOST_HARD_ROUNDS_SESSIONS,
      },
    ];
  }

  private static supersetOnSameMuscle(
    block: Block,
    session: Session,
    exercisesById: ExercisesById,
  ): PublishWarning[] {
    const sharesMuscle = session.rows.some((row, index) => {
      if (row.supersetGroup === undefined) return false;
      const muscles = PublishWarnings.primaryMusclesOf(row, exercisesById);

      return session.rows
        .slice(index + 1)
        .some(
          (later) =>
            later.slot === row.slot &&
            later.supersetGroup === row.supersetGroup &&
            PublishWarnings.works(later, muscles, exercisesById),
        );
    });
    if (!sharesMuscle) return [];

    return [
      {
        code: "superset-same-muscle",
        blockId: block.id,
        sessionId: session.id,
        sessionName: session.name,
      },
    ];
  }

  private static overTarget(
    block: Block,
    session: Session,
    context: PublishWarningContext,
  ): PublishWarning[] {
    const weekContext = { block, ...context };
    if (!SessionTiming.isOverTarget(session, weekContext)) return [];
    const minutes = SessionTiming.longestWeekMinutes(session, weekContext);

    return [
      {
        code: "session-over-target",
        blockId: block.id,
        sessionId: session.id,
        sessionName: session.name,
        minutes,
      },
    ];
  }

  private static listedOnce(warnings: PublishWarning[]): PublishWarning[] {
    const listed = new Set<string>();

    return warnings.filter((warning) => {
      const identity = PublishWarnings.identityOf(warning);
      if (listed.has(identity)) return false;
      listed.add(identity);

      return true;
    });
  }

  private static isHardDay(block: Block, day: Weekday): boolean {
    const plan = BlockCalendar.planOn(block, day);
    if (plan?.kind === "session") return true;

    return plan?.kind === "cardio" && !CardioEffort.isEasy(plan.cardio);
  }

  private static dayAfter(day: Weekday): Weekday {
    return WEEKDAYS[(WEEKDAYS.indexOf(day) + 1) % WEEKDAYS.length];
  }

  private static works(
    row: ExerciseRow,
    muscles: readonly Muscle[],
    exercisesById: ExercisesById,
  ): boolean {
    return PublishWarnings.primaryMusclesOf(row, exercisesById).some((muscle) =>
      muscles.includes(muscle),
    );
  }

  private static primaryMusclesOf(
    row: ExerciseRow,
    exercisesById: ExercisesById,
  ): readonly Muscle[] {
    return exercisesById.get(row.exerciseId)?.primaryMuscles ?? [];
  }
}
