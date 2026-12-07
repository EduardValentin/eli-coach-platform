import type {
  BlockType,
  ClientIdentity,
  ClientLevel,
  LibraryExercise,
  ProgramContent,
  ProgramLanguage,
  PublishedPlan,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/domain/program";

export type ProgramPlanView = {
  versionNumber: number;
  publishedAt: string;
  dayOne: string;
  blocks: { id: string; type: BlockType; weeks: number; written: boolean }[];
  checkInWeekday: Weekday | null;
  now: string;
};

export type ProgramReadingView = {
  content: ProgramContent;
  level: ClientLevel;
  language: ProgramLanguage;
  libraryExercises: LibraryExercise[];
};

export type ProgramPageView =
  | {
      state: "draft";
      client: ClientIdentity;
      coachingEnded: boolean;
      versionNumber: number;
    }
  | {
      state: "published";
      client: ClientIdentity;
      coachingEnded: boolean;
      plan: ProgramPlanView;
      reading: ProgramReadingView;
    };

type PlanReading = {
  plan: PublishedPlan;
  checkInWeekday: Weekday | null;
  now: Date;
};

export function presentProgramPlan({
  plan,
  checkInWeekday,
  now,
}: PlanReading): ProgramPlanView {
  return {
    versionNumber: plan.versionNumber,
    publishedAt: plan.publishedAt.toISOString(),
    dayOne: plan.dayOne.toISOString(),
    blocks: plan.blocks.map(({ id, type, weeks, written }) => ({
      id,
      type,
      weeks,
      written,
    })),
    checkInWeekday,
    now: now.toISOString(),
  };
}
