import type {
  BlockType,
  ClientIdentity,
  PublishedPlan,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/domain/program";

export type ProgramPlanView = {
  versionNumber: number;
  publishedAt: string;
  dayOne: string;
  blocks: { id: string; type: BlockType; weeks: number }[];
  checkInWeekday: Weekday | null;
  now: string;
};

export type ProgramPageView =
  | {
      state: "draft";
      client: ClientIdentity;
      coachingEnded: boolean;
      versionNumber: number;
    }
  | { state: "published"; client: ClientIdentity; plan: ProgramPlanView };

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
    blocks: plan.blocks.map(({ id, type, weeks }) => ({ id, type, weeks })),
    checkInWeekday,
    now: now.toISOString(),
  };
}
