import {
  CLIENT_LEVELS,
  type Block,
  type BlockSetup,
  PROGRAM_LANGUAGES,
  type ClientAllergens,
  type ClientGender,
  type ClientLevel,
  type DraftCycle,
  type DraftNutritionFacts,
  type FoodAllergens,
  type GuideTexts,
  type Equipment,
  type LibraryExercise,
  type PlaceableNutrition,
  type ProgramContent,
  type ProgramLanguage,
  type SessionMinutes,
  type TrainingDays,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import { z } from "zod";

import type { OwnFormulaView } from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import {
  guideTextsSchema,
  programContentSchema,
} from "~/bounded-contexts/programs/training-programs/public/program-content-schema";

export const programDraftSaveRequestSchema = z.strictObject({
  content: programContentSchema,
  guideTexts: guideTextsSchema,
  changeNote: z.string(),
  level: z.enum(CLIENT_LEVELS),
  language: z.enum(PROGRAM_LANGUAGES),
  updatedAt: z.iso.datetime(),
});

export const programDraftSavedAnswerSchema = z.strictObject({
  status: z.literal("saved"),
  updatedAt: z.iso.datetime(),
});

export const PROGRAM_DRAFT_REFUSALS = [
  "changed-elsewhere",
  "not-a-draft",
  "level-and-language-fixed",
  "no-program",
] as const;

export const programDraftRefusalSchema = z.strictObject({
  error: z.enum(PROGRAM_DRAFT_REFUSALS),
});

type ProgramDraftClient = {
  clientId: string;
  firstName: string;
  lastName: string;
  gender: ClientGender;
};

export type ProgramDraftClientProfile = {
  goal: string | null;
  equipment: string[];
  trainingPlace: string | null;
  trainingDays: TrainingDays;
  sessionMinutes: SessionMinutes;
  limitations: string;
};

export type PublishedPlanView = {
  versionNumber: number;
  publishedAt: string;
  dayOne: string;
  blocks: Block[];
};

export type ProgramDraftView =
  | { state: "no-program"; client: ProgramDraftClient }
  | {
      state: "draft";
      client: ProgramDraftClient;
      coachingEnded: boolean;
      level: ClientLevel;
      language: ProgramLanguage;
      versionNumber: number;
      content: ProgramContent;
      guideTexts: GuideTexts;
      changeNote: string;
      updatedAt: string;
      startingBlockSetup: BlockSetup;
      libraryExercises: LibraryExercise[];
      nutritionLibrary: PlaceableNutrition;
      clientAllergens: ClientAllergens;
      foodAllergens: FoodAllergens;
      clientProfile: ProgramDraftClientProfile | null;
      nutritionFacts: DraftNutritionFacts;
      ownFormulas: OwnFormulaView[];
      cycle: DraftCycle;
      libraryEquipment: Equipment[];
      now: string;
      publishOpensAt: string | null;
      dayOne: string | null;
      publishedPlan: PublishedPlanView | null;
    };
