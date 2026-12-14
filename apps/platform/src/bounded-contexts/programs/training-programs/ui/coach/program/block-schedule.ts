import type {
  Block,
  CalendarDay,
  ClientLevel,
  LibraryExercise,
  ProgressionContext,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

/** Where a block sits in the plan: the plan week of its week 1 and, once the program has a day 1, the day its week 1 starts. */
export type BlockSchedule = {
  block: Block;
  level: ClientLevel;
  firstPlanWeek: number;
  firstDay: CalendarDay | null;
};

export function progressionContextOf(
  schedule: BlockSchedule,
  exercise: LibraryExercise | undefined,
): ProgressionContext {
  return { block: schedule.block, level: schedule.level, exercise };
}
