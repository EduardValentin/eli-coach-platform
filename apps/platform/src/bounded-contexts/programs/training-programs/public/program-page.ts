import type {
  BlockType,
  ClientIdentity,
  ClientLevel,
  GuideTexts,
  LibraryExercise,
  NoProgramStanding,
  ProgramContent,
  ProgramLanguage,
  PublishedPlan,
  RecipeSwap,
  VersionListing,
  VersionNutrition,
  VersionStatus,
} from "~/bounded-contexts/programs/training-programs/domain/program";

export type { NoProgramStanding };

export type PublishedPlanView = {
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
};

export type ProgramPlanView = PublishedPlanView & { now: string };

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
  changeNote: string;
};

export type VersionNutritionView = {
  versionNumber: number;
  nutrition: VersionNutrition;
  swaps: RecipeSwap[];
};

export type ProgramPageView =
  | {
      state: "no-program";
      client: ClientIdentity;
      standing: NoProgramStanding;
    }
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
      nutrition: VersionNutritionView[];
    };

type PublishedPlanFacts = {
  plan: PublishedPlan;
};

export function presentPublishedPlan({
  plan,
}: PublishedPlanFacts): PublishedPlanView {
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
  };
}

export function presentProgramPlan({
  now,
  ...facts
}: PublishedPlanFacts & { now: Date }): ProgramPlanView {
  return { ...presentPublishedPlan(facts), now: now.toISOString() };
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
  return versions.map(({ number, status, publishedAt, changeNote }) => ({
    number,
    status,
    publishedAt: publishedAt?.toISOString() ?? null,
    changeNote,
  }));
}
