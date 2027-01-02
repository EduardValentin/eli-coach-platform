import { AlternativeOffer, type AllergenFacts } from "./alternative-offer";
import { BlockFilling } from "./block-filling";
import type { CalendarDay } from "./calendar-day";
import type {
  ClientCoaching,
  ClientCoachingFacts,
} from "./client-coaching-port";
import type { ClientIdentity } from "./client-identity-port";
import type { ClientCycle } from "./cycle-phase-targets";
import type { VersionExerciseUsage } from "./exercise-usage-port";
import type { VersionNutritionUsage } from "./nutrition-usage-port";
import { PlacedNutritionIds } from "./placed-nutrition-ids";
import {
  PlacedRecipeReading,
  type RecipeReading,
} from "./placed-recipe-reading";
import { PlanUnderWay } from "./plan-under-way";
import type { Block, ExerciseRow, ProgramContent } from "./program-content";
import { ProgramExerciseIds } from "./program-exercise-ids";
import { hasChangeNote, isWritten, standardGuideTexts } from "./program-texts";
import type { GuideTexts } from "./program-texts";
import type { ProgramSetup } from "./program-setup";
import {
  ProgramVersion,
  type DraftReading,
  type DraftSummary,
  type ProgramVersionSnapshot,
} from "./program-version";
import { PublishRefusals, type PublishRefusal } from "./publish-refusals";
import type { StoredRecipeSwap } from "./recipe-swaps-port";
import {
  VersionNutritionReading,
  type VersionNutrition,
} from "./version-nutrition";
import type {
  BlockType,
  ClientLevel,
  ProgramLanguage,
  VersionStatus,
  Weekday,
} from "./vocabulary";

export type ProgramSnapshot = {
  id: string;
  clientId: string;
  goal: string;
  level: ClientLevel;
  language: ProgramLanguage;
  createdAt: Date;
  updatedAt: Date;
  dayOne: Date | null;
  versions: ProgramVersionSnapshot[];
};

type StartedProgramInput = {
  id: string;
  clientId: string;
  setup: ProgramSetup;
  content: ProgramContent;
  at: Date;
};

type ProgramFields = Omit<ProgramSnapshot, "versions">;

type EligibilitySources = {
  client: ClientIdentity;
  coachingEnded: boolean;
  clientCoaching: ClientCoaching;
};

type EligibilityInput = EligibilitySources & { program: Program | null };

export type ProgramEligibility =
  | ({ status: "has-program"; program: Program } & EligibilitySources)
  | ({ status: "coaching-ended" | "not-approved" } & EligibilitySources)
  | ({
      status: "eligible";
      coachingFacts: ClientCoachingFacts;
    } & EligibilitySources);

export type NoProgramStanding = "waiting" | "ready-to-build" | "coaching-ended";

type DraftChanges = {
  content: ProgramContent;
  guideTexts: GuideTexts;
  changeNote: string;
  level: ClientLevel;
  language: ProgramLanguage;
  at: Date;
};

export type PublishDay = {
  today: CalendarDay;
  dayOne: CalendarDay | null;
};

type ProgramPublishing =
  | { status: "published"; program: Program }
  | { status: "refused"; refusals: PublishRefusal[] }
  | { status: "not-a-draft" };

export type VersionReading = {
  plan: PublishedPlan;
  content: ProgramContent;
  guideTexts: GuideTexts;
  changeNote: string;
};

export type RecipeRequest = {
  placedRecipeId: string;
  versionNumber: number | null;
};

/** Her stored swaps, and what decides which alternatives she is offered now. */
type ChosenAlternatives = {
  swaps: readonly Pick<StoredRecipeSwap, "versionNumber" | "alternativeId">[];
  facts: AllergenFacts;
};

type AlternativeChoice = {
  versionNumber: number;
  weekday: Weekday;
  placedRecipeId: string;
  alternativeId: string;
};

export type WhatChanged = { versionNumber: number; changeNote: string };

export type PublishedPlan = {
  versionNumber: number;
  publishedAt: Date;
  dayOne: Date;
  blocks: {
    id: string;
    type: BlockType;
    weeks: number;
    written: boolean;
    filled: boolean;
  }[];
};

/** A version's plan as if it were published at `at`: a program without day 1 starts on that day. */
export function planPublishedAt(
  version: {
    versionNumber: number;
    content: ProgramContent;
    dayOne: Date | null;
  },
  at: Date,
): PublishedPlan {
  return {
    versionNumber: version.versionNumber,
    publishedAt: at,
    dayOne: version.dayOne ?? at,
    blocks: version.content.plan.blocks.map((block) => ({
      id: block.id,
      type: block.type,
      weeks: block.weeks,
      written: BlockFilling.isWritten(block),
      filled: BlockFilling.isFilled(block),
    })),
  };
}

export type VersionListing = {
  number: number;
  status: VersionStatus;
  publishedAt: Date | null;
  changeNote: string;
};

type NextVersionStart =
  | { status: "started"; program: Program }
  | { status: "draft-exists" | "nothing-published" };

type DraftDiscard = "whole-program" | "draft-only" | "none";

type DraftSaving =
  | { status: "saved"; program: Program }
  | {
      status: "not-a-draft" | "level-and-language-fixed" | "not-well-formed";
    };

export class Program {
  private constructor(
    private readonly fields: ProgramFields,
    private readonly versions: readonly ProgramVersion[],
  ) {}

  static started({
    id,
    clientId,
    setup,
    content,
    at,
  }: StartedProgramInput): Program {
    const { goal, level, language } = setup.values;

    return new Program(
      {
        id,
        clientId,
        goal,
        level,
        language,
        createdAt: at,
        updatedAt: at,
        dayOne: null,
      },
      [
        ProgramVersion.firstDraft({
          content,
          guideTexts: standardGuideTexts(language),
          at,
        }),
      ],
    );
  }

  static reconstitute({ versions, ...fields }: ProgramSnapshot): Program {
    return new Program(
      fields,
      versions.map((version) => ProgramVersion.reconstitute(version)),
    );
  }

  static eligibilityFor({
    program,
    ...sources
  }: EligibilityInput): ProgramEligibility {
    const { coachingEnded, clientCoaching } = sources;

    if (program) return { status: "has-program", ...sources, program };
    if (coachingEnded) return { status: "coaching-ended", ...sources };
    if (clientCoaching.answers.status === "not-approved") {
      return { status: "not-approved", ...sources };
    }

    return {
      status: "eligible",
      ...sources,
      coachingFacts: clientCoaching.answers.coachingFacts,
    };
  }

  static noProgramStandingOf(
    eligibility: Exclude<ProgramEligibility, { status: "has-program" }>,
  ): NoProgramStanding {
    switch (eligibility.status) {
      case "not-approved":
        return "waiting";
      case "eligible":
        return "ready-to-build";
      case "coaching-ended":
        return "coaching-ended";
    }
  }

  get id(): string {
    return this.fields.id;
  }

  get clientId(): string {
    return this.fields.clientId;
  }

  get level(): ClientLevel {
    return this.fields.level;
  }

  get dayOne(): Date | null {
    return this.fields.dayOne;
  }

  get language(): ProgramLanguage {
    return this.fields.language;
  }

  draftSummary(): DraftSummary | null {
    return this.draftVersion()?.summary() ?? null;
  }

  draft(): DraftReading | null {
    return this.draftVersion()?.draftReading() ?? null;
  }

  publishedReading(): VersionReading | null {
    return this.readingOf(this.publishedSnapshot());
  }

  /** A published or superseded version's own plan, publication time and content. Null for a draft, a number the program does not have, or a program without day 1. */
  versionReading(versionNumber: number): VersionReading | null {
    const snapshot = this.versions
      .map((version) => version.toSnapshot())
      .find((candidate) => candidate.number === versionNumber);

    return this.readingOf(snapshot);
  }

  /** The published version's change note when the client is shown it: from version 2 and written. */
  whatChanged(): WhatChanged | null {
    const published = this.publishedSnapshot();

    if (
      !published ||
      !hasChangeNote(published.number) ||
      !isWritten(published.changeNote)
    ) {
      return null;
    }

    return {
      versionNumber: published.number,
      changeNote: published.changeNote,
    };
  }

  publishedPlan(): PublishedPlan | null {
    return this.publishedReading()?.plan ?? null;
  }

  publishedExerciseIds(): ReadonlySet<string> {
    const ids = this.versions
      .map((version) => version.toSnapshot())
      .filter((version) => version.status !== "draft")
      .flatMap((version) => ProgramExerciseIds.usedBy(version.content));

    return new Set(ids);
  }

  /** A recipe placed in a published or superseded version: the version asked for, or the newest that holds it when none is. Never a draft's. */
  publishedRecipe({
    placedRecipeId,
    versionNumber,
  }: RecipeRequest): RecipeReading | null {
    const [newest] = this.versionsToOpen(versionNumber).flatMap(
      ({ content }) => PlacedRecipeReading.of(content, placedRecipeId) ?? [],
    );

    return newest ?? null;
  }

  /** An alternative in a published or superseded version, found as a placed recipe is, when a swap on that version chose it and it is still offered to her. */
  chosenAlternative(
    { placedRecipeId, versionNumber }: RecipeRequest,
    chosen: ChosenAlternatives,
  ): RecipeReading | null {
    const newest = this.versionsToOpen(versionNumber).find(
      ({ content }) =>
        PlacedRecipeReading.ofAlternative(content, placedRecipeId) !== null,
    );

    return (
      (newest &&
        this.chosenAlternativesIn(newest, chosen).find(
          (alternative) => alternative.placedRecipeId === placedRecipeId,
        )) ??
      null
    );
  }

  /** The library recipes placed in published and superseded versions, without alternatives. */
  publishedRecipeIds(): ReadonlySet<string> {
    const ids = this.versions
      .map((version) => version.toSnapshot())
      .filter((version) => version.status !== "draft")
      .flatMap((version) =>
        PlacedRecipeReading.libraryRecipeIdsIn(version.content),
      );

    return new Set(ids);
  }

  /** The library recipes of the alternatives `chosenAlternative` opens. */
  chosenAlternativeRecipeIds(chosen: ChosenAlternatives): ReadonlySet<string> {
    const ids = this.versionsToOpen(null)
      .flatMap((version) => this.chosenAlternativesIn(version, chosen))
      .map(({ libraryRecipeId }) => libraryRecipeId);

    return new Set(ids);
  }

  /** The cues the coach wrote for the exercise in the published version's session rows, each once and trimmed; the library's cues when she wrote none; none when both are empty. */
  publishedCuesOf(exerciseId: string, libraryCues: string): string[] {
    const written = this.publishedRowsOf(exerciseId)
      .map((row) => row.cues.trim())
      .filter((cue) => cue !== "");
    const cues = written.length > 0 ? written : [libraryCues.trim()];

    return [...new Set(cues.filter((cue) => cue !== ""))];
  }

  /** The swaps the published version's session rows give the exercise, in stored order, each once, without the exercise itself. */
  publishedSwapIdsOf(exerciseId: string): string[] {
    const swapIds = this.publishedRowsOf(exerciseId)
      .flatMap((row) => row.substitutions)
      .filter((swapId) => swapId !== exerciseId);

    return [...new Set(swapIds)];
  }

  versionListing(): VersionListing[] {
    return this.versions
      .map((version) => {
        const { number, status, publishedAt, changeNote } =
          version.toSnapshot();

        return { number, status, publishedAt, changeNote };
      })
      .sort((first, second) => first.number - second.number);
  }

  /** The nutrition of each published or superseded version that has any, by ascending number, with the alternatives the facts let the client be offered, or none without facts. Never a draft's. */
  nutritionByVersion(facts?: AllergenFacts): {
    versionNumber: number;
    nutrition: VersionNutrition;
  }[] {
    return this.versions
      .map((version) => version.toSnapshot())
      .filter((version) => version.status !== "draft")
      .sort((first, second) => first.number - second.number)
      .flatMap(({ number, content }) => {
        const nutrition = VersionNutritionReading.of(
          content,
          facts && AlternativeOffer.offeredIn(content, facts),
        );

        return nutrition ? [{ versionNumber: number, nutrition }] : [];
      });
  }

  /** Whether a published or superseded version shows the client this alternative under the recipe, placed in a meal of the weekday. */
  offersAlternative(
    {
      versionNumber,
      weekday,
      placedRecipeId,
      alternativeId,
    }: AlternativeChoice,
    facts: AllergenFacts,
  ): boolean {
    const shown = this.nutritionByVersion(facts).find(
      (version) => version.versionNumber === versionNumber,
    );

    return (shown?.nutrition.mealWeek[weekday] ?? [])
      .flatMap((meal) => meal.items)
      .some(
        (item) =>
          item.kind === "recipe" &&
          item.id === placedRecipeId &&
          item.alternatives.some(({ id }) => id === alternativeId),
      );
  }

  /** The foods of the alternatives in published and superseded versions, each once. Never a draft's. */
  alternativeFoodIds(): string[] {
    const foodIds = this.versions
      .map((version) => version.toSnapshot())
      .filter((version) => version.status !== "draft")
      .flatMap((version) => AlternativeOffer.foodIdsIn(version.content));

    return [...new Set(foodIds)];
  }

  /** The published and superseded versions, newest first: the one asked for, or all when none is. */
  private versionsToOpen(
    versionNumber: number | null,
  ): ProgramVersionSnapshot[] {
    return this.versions
      .map((version) => version.toSnapshot())
      .filter(
        ({ number, status }) =>
          status !== "draft" &&
          (versionNumber === null || number === versionNumber),
      )
      .sort((first, second) => second.number - first.number);
  }

  private chosenAlternativesIn(
    { number, content }: ProgramVersionSnapshot,
    { swaps, facts }: ChosenAlternatives,
  ): RecipeReading[] {
    const offered = AlternativeOffer.offeredIn(content, facts);

    return swaps
      .filter(
        ({ versionNumber, alternativeId }) =>
          versionNumber === number && offered.has(alternativeId),
      )
      .flatMap(
        ({ alternativeId }) =>
          PlacedRecipeReading.ofAlternative(content, alternativeId) ?? [],
      );
  }

  private readingOf(
    snapshot: ProgramVersionSnapshot | undefined,
  ): VersionReading | null {
    const { dayOne } = this.fields;

    if (!snapshot?.publishedAt || !dayOne) {
      return null;
    }

    return {
      plan: planPublishedAt(
        { versionNumber: snapshot.number, content: snapshot.content, dayOne },
        snapshot.publishedAt,
      ),
      content: snapshot.content,
      guideTexts: snapshot.guideTexts,
      changeNote: snapshot.changeNote,
    };
  }

  private publishedSnapshot(): ProgramVersionSnapshot | undefined {
    return this.publishedVersion()?.toSnapshot();
  }

  private publishedRowsOf(exerciseId: string): ExerciseRow[] {
    const blocks = this.publishedSnapshot()?.content.plan.blocks ?? [];

    return blocks
      .flatMap((block) => block.sessions)
      .flatMap((session) => session.rows)
      .filter((row) => row.exerciseId === exerciseId);
  }

  draftUsage(coachAccountId: string): VersionExerciseUsage | null {
    const draft = this.draft();

    return (
      draft && {
        coachAccountId,
        programId: this.id,
        versionNumber: draft.versionNumber,
        exerciseIds: ProgramExerciseIds.usedBy(draft.content),
      }
    );
  }

  draftNutritionUsage(coachAccountId: string): VersionNutritionUsage | null {
    const draft = this.draft();

    return (
      draft && {
        coachAccountId,
        programId: this.id,
        versionNumber: draft.versionNumber,
        ...PlacedNutritionIds.usedBy(draft.content),
      }
    );
  }

  saveDraft({
    content,
    guideTexts,
    changeNote,
    level,
    language,
    at,
  }: DraftChanges): DraftSaving {
    const draft = this.draftVersion();
    const levelOrLanguageChanged =
      level !== this.fields.level || language !== this.fields.language;

    if (!draft) {
      return { status: "not-a-draft" };
    }
    if (levelOrLanguageChanged && !draft.isFirst) {
      return { status: "level-and-language-fixed" };
    }
    if (!ProgramVersion.isWellFormed(content)) {
      return { status: "not-well-formed" };
    }

    return {
      status: "saved",
      program: new Program(
        { ...this.fields, level, language, updatedAt: at },
        this.versions.map((version) =>
          version === draft
            ? draft.withChanges(
                {
                  content,
                  guideTexts,
                  changeNote: hasChangeNote(draft.number) ? changeNote : "",
                },
                at,
              )
            : version,
        ),
      ),
    };
  }

  startNextVersion(at: Date): NextVersionStart {
    if (this.draftVersion()) {
      return { status: "draft-exists" };
    }

    const published = this.publishedSnapshot();

    if (!published) {
      return { status: "nothing-published" };
    }

    const draft = ProgramVersion.nextDraft({
      number: Math.max(...this.versions.map((version) => version.number)) + 1,
      content: structuredClone(published.content),
      guideTexts: structuredClone(published.guideTexts),
      at,
    });

    return {
      status: "started",
      program: new Program({ ...this.fields, updatedAt: at }, [
        ...this.versions,
        draft,
      ]),
    };
  }

  publish(at: Date, day: PublishDay, client: ClientCycle): ProgramPublishing {
    const draft = this.draftVersion();

    if (!draft) {
      return { status: "not-a-draft" };
    }

    const refusals = this.publishRefusalsOf(
      draft.draftReading().content.plan.blocks,
      day,
    );

    if (refusals.length > 0) {
      return { status: "refused", refusals };
    }

    return {
      status: "published",
      program: new Program(
        { ...this.fields, dayOne: this.fields.dayOne ?? at, updatedAt: at },
        this.versions.map((version) => {
          if (version === draft) return draft.asPublishedAt(at, client);
          if (version.isPublished) return version.asSuperseded();

          return version;
        }),
      ),
    };
  }

  draftDiscard(): DraftDiscard {
    if (!this.draftVersion()) {
      return "none";
    }

    return this.versions.every((version) => version.isDraft)
      ? "whole-program"
      : "draft-only";
  }

  toSnapshot(): ProgramSnapshot {
    return {
      ...this.fields,
      versions: this.versions.map((version) => version.toSnapshot()),
    };
  }

  private draftVersion(): ProgramVersion | undefined {
    return this.versions.find((version) => version.isDraft);
  }

  private publishedVersion(): ProgramVersion | undefined {
    return this.versions.find((version) => version.isPublished);
  }

  private publishRefusalsOf(
    draftBlocks: readonly Block[],
    { today, dayOne }: PublishDay,
  ): PublishRefusal[] {
    const published = this.publishedSnapshot();
    const placeRefusals =
      published && dayOne
        ? PlanUnderWay.on(
            { blocks: published.content.plan.blocks, dayOne },
            today,
          ).placeRefusalsOf(draftBlocks)
        : [];

    return [
      ...placeRefusals,
      ...PublishRefusals.contentOf(draftBlocks, {
        dayOne: dayOne ?? today,
        today,
      }),
    ];
  }
}
