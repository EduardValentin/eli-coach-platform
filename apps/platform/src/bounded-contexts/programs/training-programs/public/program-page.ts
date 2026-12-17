import type {
  BlockType,
  ClientIdentity,
  ClientLevel,
  GuideTexts,
  LibraryExercise,
  ProgramContent,
  ProgramLanguage,
  PublishedPlan,
  VersionListing,
  VersionStatus,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/domain/program";

export type ProgramPlanView = {
  versionNumber: number;
  publishedAt: string;
  dayOne: string;
  blocks: {
    id: string;
    type: BlockType;
    weeks: number;
    written: boolean;
    filled: boolean;
  }[];
  checkInWeekday: Weekday | null;
  now: string;
};

export type ProgramReadingView = {
  content: ProgramContent;
  guideTexts: GuideTexts;
  level: ClientLevel;
  language: ProgramLanguage;
  libraryExercises: LibraryExercise[];
};

export type NextVersionOffer = "new-version" | "continue-draft" | "none";

export type ProgramVersionRow = {
  number: number;
  status: VersionStatus;
  publishedAt: string | null;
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
      versions: ProgramVersionRow[];
      nextVersion: NextVersionOffer;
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
    blocks: plan.blocks.map(({ id, type, weeks, written, filled }) => ({
      id,
      type,
      weeks,
      written,
      filled,
    })),
    checkInWeekday,
    now: now.toISOString(),
  };
}

export function presentNextVersion({
  draftVersionNumber,
  coachingEnded,
}: {
  draftVersionNumber: number | null;
  coachingEnded: boolean;
}): NextVersionOffer {
  if (draftVersionNumber !== null) return "continue-draft";
  if (coachingEnded) return "none";

  return "new-version";
}

export function presentVersionRows(
  versions: readonly VersionListing[],
): ProgramVersionRow[] {
  return versions.map(({ number, status, publishedAt }) => ({
    number,
    status,
    publishedAt: publishedAt?.toISOString() ?? null,
  }));
}
