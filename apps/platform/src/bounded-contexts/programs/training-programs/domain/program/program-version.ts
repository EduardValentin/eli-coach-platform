import { BlockFilling } from "./block-filling";
import { BlockWeeks } from "./block-weeks";
import {
  CyclePhaseTargeting,
  type ClientCycle,
  type CyclePhaseTargets,
} from "./cycle-phase-targets";
import { DailyTargetsCalculation } from "./daily-targets";
import { MealPlanEditing } from "./meal-plan";
import {
  MAX_SUBSTITUTIONS,
  MAX_WARM_UP_ITEMS,
  SINGLE_UNIT_SLOTS,
  type Block,
  type ExerciseRow,
  type Nutrition,
  type ProgramContent,
  type Session,
} from "./program-content";
import type { GuideTexts } from "./program-texts";
import { RowWeeks } from "./row-weeks";
import type { BlockType, VersionStatus } from "./vocabulary";
import { WeightSuggestion } from "./weight-suggestion";

export type ProgramVersionSnapshot = {
  number: number;
  status: VersionStatus;
  content: ProgramContent;
  guideTexts: GuideTexts;
  changeNote: string;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
};

type BlockSummary = {
  type: BlockType;
  weeks: number;
  filledSessions: number;
  sessions: number;
};

type DraftGap = { kind: "sessions-without-exercises"; count: number };

export type DraftSummary = {
  versionNumber: number;
  blocks: BlockSummary[];
  stillMissing: DraftGap[];
};

export type DraftReading = {
  versionNumber: number;
  content: ProgramContent;
  guideTexts: GuideTexts;
  changeNote: string;
  updatedAt: Date;
};

type FirstDraftInput = {
  content: ProgramContent;
  guideTexts: GuideTexts;
  at: Date;
};

type VersionChanges = Pick<
  ProgramVersionSnapshot,
  "content" | "guideTexts" | "changeNote"
>;

type NextDraftInput = FirstDraftInput & { number: number };

export class ProgramVersion {
  private constructor(private readonly snapshot: ProgramVersionSnapshot) {}

  static firstDraft({
    content,
    guideTexts,
    at,
  }: FirstDraftInput): ProgramVersion {
    return ProgramVersion.nextDraft({ number: 1, content, guideTexts, at });
  }

  static nextDraft({
    number,
    content,
    guideTexts,
    at,
  }: NextDraftInput): ProgramVersion {
    return new ProgramVersion({
      number,
      status: "draft",
      content: ProgramVersion.withCyclePhases(
        content,
        CyclePhaseTargeting.forNextDraft,
      ),
      guideTexts,
      changeNote: "",
      createdAt: at,
      updatedAt: at,
      publishedAt: null,
    });
  }

  static reconstitute(stored: ProgramVersionSnapshot): ProgramVersion {
    return new ProgramVersion(stored);
  }

  static isWellFormed(content: ProgramContent): boolean {
    return (
      content.plan.blocks.every(
        (block) =>
          BlockWeeks.isAllowed(block.type, block.weeks) &&
          ProgramVersion.calendarNamesItsOwnDays(block) &&
          block.sessions.every(ProgramVersion.isSessionWellFormed),
      ) && ProgramVersion.isNutritionWellFormed(content.nutrition ?? {})
    );
  }

  get number(): number {
    return this.snapshot.number;
  }

  get isDraft(): boolean {
    return this.snapshot.status === "draft";
  }

  get isPublished(): boolean {
    return this.snapshot.status === "published";
  }

  get isFirst(): boolean {
    return this.snapshot.number === 1;
  }

  draftReading(): DraftReading {
    const { number, content, guideTexts, changeNote, updatedAt } =
      this.snapshot;

    return {
      versionNumber: number,
      content,
      guideTexts,
      changeNote,
      updatedAt,
    };
  }

  withChanges(changes: VersionChanges, at: Date): ProgramVersion {
    return new ProgramVersion({ ...this.snapshot, ...changes, updatedAt: at });
  }

  asPublishedAt(at: Date, client: ClientCycle): ProgramVersion {
    return new ProgramVersion({
      ...this.snapshot,
      content: ProgramVersion.withCyclePhases(
        this.snapshot.content,
        (targets) => CyclePhaseTargeting.asPublished(targets, client),
      ),
      status: "published",
      updatedAt: at,
      publishedAt: at,
    });
  }

  asSuperseded(): ProgramVersion {
    return new ProgramVersion({ ...this.snapshot, status: "superseded" });
  }

  summary(): DraftSummary {
    const blocks = this.snapshot.content.plan.blocks.map(
      (block): BlockSummary => ({
        type: block.type,
        weeks: block.weeks,
        filledSessions: BlockFilling.filledSessionCount(block),
        sessions: block.sessions.length,
      }),
    );
    const sessionsWithoutExercises = blocks.reduce(
      (sum, block) => sum + block.sessions - block.filledSessions,
      0,
    );

    return {
      versionNumber: this.snapshot.number,
      blocks,
      stillMissing:
        sessionsWithoutExercises > 0
          ? [
              {
                kind: "sessions-without-exercises",
                count: sessionsWithoutExercises,
              },
            ]
          : [],
    };
  }

  toSnapshot(): ProgramVersionSnapshot {
    return { ...this.snapshot };
  }

  private static withCyclePhases(
    content: ProgramContent,
    change: (targets: CyclePhaseTargets) => CyclePhaseTargets,
  ): ProgramContent {
    const { nutrition } = content;

    if (!nutrition?.cyclePhases) {
      return content;
    }

    return {
      ...content,
      nutrition: {
        ...nutrition,
        cyclePhases: change(nutrition.cyclePhases),
      },
    };
  }

  private static isNutritionWellFormed({
    dailyTargets,
    mealPlan,
    cyclePhases,
    dismissedWeight,
    refitFromCalories,
  }: Nutrition): boolean {
    return (
      (dailyTargets === undefined ||
        DailyTargetsCalculation.isWellFormed(dailyTargets)) &&
      (mealPlan === undefined || MealPlanEditing.isWellFormed(mealPlan)) &&
      (cyclePhases === undefined ||
        CyclePhaseTargeting.isWellFormed(cyclePhases)) &&
      (dismissedWeight === undefined ||
        WeightSuggestion.isWellFormed(dismissedWeight)) &&
      (refitFromCalories === undefined ||
        DailyTargetsCalculation.allowsDailyCalories(refitFromCalories))
    );
  }

  private static isSessionWellFormed(session: Session): boolean {
    const { warmUp, coolDown, rows } = session;

    return (
      SINGLE_UNIT_SLOTS.every(
        (slot) => rows.filter((row) => row.slot === slot).length <= 1,
      ) &&
      rows.every(ProgramVersion.isRowWellFormed) &&
      warmUp.items.length <= MAX_WARM_UP_ITEMS &&
      ProgramVersion.hasNoRepeats(warmUp.items) &&
      ProgramVersion.hasNoRepeats(coolDown.items)
    );
  }

  private static isRowWellFormed(row: ExerciseRow): boolean {
    const supersetInPlace =
      row.supersetGroup === undefined || !SINGLE_UNIT_SLOTS.includes(row.slot);

    return (
      supersetInPlace &&
      row.substitutions.length <= MAX_SUBSTITUTIONS &&
      !row.substitutions.includes(row.exerciseId) &&
      RowWeeks.isWellFormed(row)
    );
  }

  private static hasNoRepeats(
    items: readonly { exerciseId: string }[],
  ): boolean {
    return new Set(items.map((item) => item.exerciseId)).size === items.length;
  }

  private static calendarNamesItsOwnDays(block: Block): boolean {
    const sessionIds = new Set(block.sessions.map((session) => session.id));
    const cardioIds = new Set(block.cardioSessions.map((cardio) => cardio.id));

    return Object.values(block.calendar).every((entry) => {
      if (entry.kind === "session") return sessionIds.has(entry.sessionId);
      if (entry.kind === "cardio") return cardioIds.has(entry.cardioId);

      return true;
    });
  }
}
