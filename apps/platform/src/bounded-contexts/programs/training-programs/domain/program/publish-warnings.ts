import type { ListedPlan } from "./block-editing";
import { CardioEffort } from "./cardio-effort";
import type { LibraryExercise, Muscle } from "./library-exercise";
import type { Block, ExerciseRow, Session } from "./program-content";
import { SessionTiming } from "./session-timing";
import {
  WEEKDAYS,
  weekdayAbbreviation,
  type ClientLevel,
  type Slot,
  type Weekday,
} from "./vocabulary";

type PublishWarningCode =
  | "loading-weeks-without-deload"
  | "strength-for-beginner"
  | "muscle-under-twice"
  | "hard-days-in-a-row"
  | "hiit-before-heavy-legs"
  | "hiit-over-two"
  | "superset-same-muscle"
  | "session-over-target";

export type PublishWarning = {
  code: PublishWarningCode;
  message: string;
  blockId?: string;
  sessionId?: string;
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
      ...PublishWarnings.hardRoundsOverTwo(block),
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
        message: `More than ${limit} loading weeks without a Deload`,
        blockId: pastLimit.id,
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

    return [
      {
        code: "strength-for-beginner",
        message: "Strength for a client whose level is beginner",
      },
    ];
  }

  private static musclesOnOneDay(
    block: Block,
    exercisesById: ExercisesById,
  ): PublishWarning[] {
    const sessionsOnDays = WEEKDAYS.flatMap((day) => {
      const plan = PublishWarnings.planOn(block, day);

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
      code: "muscle-under-twice",
      message: `${group.name} is trained on fewer than 2 days`,
      blockId: block.id,
    }));
  }

  private static hardDaysInARow(block: Block, day: Weekday): PublishWarning[] {
    const following = PublishWarnings.dayAfter(day);
    if (!PublishWarnings.isHardDay(block, day)) return [];
    if (!PublishWarnings.isHardDay(block, following)) return [];

    return [
      {
        code: "hard-days-in-a-row",
        message: `Two hard days in a row without rest or easy cardio (${weekdayAbbreviation(day)} and ${weekdayAbbreviation(following)})`,
        blockId: block.id,
      },
    ];
  }

  private static hardRoundsBeforeHeavyLegs(
    block: Block,
    day: Weekday,
    exercisesById: ExercisesById,
  ): PublishWarning[] {
    const plan = PublishWarnings.planOn(block, day);
    const next = PublishWarnings.planOn(block, PublishWarnings.dayAfter(day));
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
        code: "hiit-before-heavy-legs",
        message: `HIIT the day before ${next.session.name}`,
        blockId: block.id,
      },
    ];
  }

  private static hardRoundsOverTwo(block: Block): PublishWarning[] {
    const hardRounds = block.cardioSessions.filter(CardioEffort.hasHardRounds);
    if (hardRounds.length <= MOST_HARD_ROUNDS_SESSIONS) return [];

    return [
      {
        code: "hiit-over-two",
        message: "More than 2 HIIT sessions a week",
        blockId: block.id,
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
        message: `${session.name} supersets two exercises on the same muscle`,
        blockId: block.id,
        sessionId: session.id,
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
        message: `${session.name}, ${minutes} min runs over the target`,
        blockId: block.id,
        sessionId: session.id,
      },
    ];
  }

  private static listedOnce(warnings: PublishWarning[]): PublishWarning[] {
    const listed = new Set<string>();

    return warnings.filter((warning) => {
      if (listed.has(warning.message)) return false;
      listed.add(warning.message);

      return true;
    });
  }

  private static isHardDay(block: Block, day: Weekday): boolean {
    const plan = PublishWarnings.planOn(block, day);
    if (plan?.kind === "session") return true;

    return plan?.kind === "cardio" && !CardioEffort.isEasy(plan.cardio);
  }

  private static planOn(block: Block, day: Weekday): ListedPlan | undefined {
    const entry = block.calendar[day];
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
