import { randomUUID } from "node:crypto";

import { UNSAFE_decodeViaTurboStream as decodeLoaderData } from "react-router";
import { z } from "zod";
import type { OwnFormulaView } from "~/bounded-contexts/programs/training-programs/public/own-formulas";

import {
  regularSubmission,
  type ClientOnboardingJourney,
  type OnboardingSubmission,
} from "./client-onboarding-journey";
import {
  ExerciseLibraryJourney,
  type ExerciseFields,
} from "./exercise-library-journey";
import {
  FoodLibraryJourney,
  type FoodFields,
  type FoodRow,
} from "./food-library-journey";
import { pageDataIn } from "./page-data";
import {
  COACH_SESSION,
  type AccountSession,
  type PlatformRig,
} from "./platform-rig";
import {
  RecipeLibraryJourney,
  type RecipeFields,
  type RecipeRow,
} from "./recipe-library-journey";
import {
  ANA,
  FIRST_PURCHASE,
  type Purchase,
  type Visitor,
} from "./subscriptions-journey";

export const SIGNED_OUT = "signed-out";

type Requester = AccountSession | typeof SIGNED_OUT;

export type ProgramSetupRequest = {
  goal: string;
  level: string;
  trainingDays: number;
  sessionMinutes: number;
  language: string;
  dailySteps: number;
  splitShape: string;
  equipment: string[];
};

export type ProgramRow = {
  id: string;
  goal: string;
  level: string;
  language: string;
};

export type StoredBlock = {
  type: string;
  weeks: number;
  calibrationWeek: boolean;
  trainingDays: number;
  targetMinutes: number;
  dailySteps: number;
  split: { shape: string };
  sessions: { name: string; rows: unknown[] }[];
  cardioSessions: {
    name: string;
    segments: { exerciseId: string; minutes: number }[];
  }[];
};

export type ProgramVersionRow = {
  number: number;
  status: string;
  content: { plan: { blocks: StoredBlock[] }; nutrition?: unknown };
  guideTexts: Record<string, string>;
  changeNote: string;
};

/** The texts of a save request that is not about texts. */
export const NO_TEXTS: DraftTexts = { guideTexts: {}, changeNote: "" };

export type DraftTexts = {
  guideTexts: Record<string, string>;
  changeNote: string;
};

/** Her own words on a version: what a client and the coach's documents print in place of the standards. */
export type VersionWords = {
  focus: string;
  personalNote: string;
  foundationIntro: string;
  texts: DraftTexts;
};

export const VERSION_ONE_WORDS: VersionWords = {
  focus: "Squat your bodyweight by spring.",
  personalNote: "Welcome aboard, we start gently.",
  foundationIntro: "**Laying the groundwork**\nTechnique comes before load.",
  texts: {
    guideTexts: {
      legend: "**Reading version one**\n**Reps** — how many to do.",
      warmUp: "**Warm-up**\nTen minutes on the rower first.",
      progression: "**How to progress:** Add one rep a week.",
    },
    changeNote: "",
  },
};

export const VERSION_TWO_WORDS: VersionWords = {
  focus: "Hold your form under heavier load.",
  personalNote: "Now we build on that base.",
  foundationIntro: "**Heavier groundwork**\nLoad starts to climb.",
  texts: {
    guideTexts: {
      legend: "**Reading version two**\n**Reps** — now counted slowly.",
      warmUp: "**Warm-up**\nFifteen minutes on the bike first.",
      progression: "**How to progress:** Add a little weight each week.",
    },
    changeNote: "Squats moved to Friday.",
  },
};

/** Daily targets that add up: 1,340 kcal at rest and 1,843 to keep her weight. */
export const DAILY_TARGETS = {
  facts: { weightKg: 64, heightCm: 165, ageYears: 34 },
  formulaVersion: "female",
  restingRateKcal: 1340,
  activityLevel: "Lightly active",
  maintenanceKcal: 1843,
  adjustmentPercent: -15,
  dailyCalories: 1567,
  macroShares: { protein: 30, carbs: 40, fat: 30 },
};

/** An own formula that gives 1,344 kcal at rest for the facts of the daily targets above. */
export const STRENGTH_CLIENTS_FORMULA = {
  name: "Strength clients",
  weightMultiplier: 10,
  heightMultiplier: 6,
  ageMultiplier: -4,
  constant: -150,
};

/** The daily targets above, worked out with the given saved formula's copy of the formula above. */
export function ownFormulaTargets(formulaId: string) {
  return {
    ...DAILY_TARGETS,
    ownFormula: { formulaId, ...STRENGTH_CLIENTS_FORMULA },
    restingRateKcal: 1344,
    maintenanceKcal: 1848,
    dailyCalories: 1571,
  };
}

/** Three meals in time order, each under an id of its own. */
export const MEAL_PLAN = {
  meals: [
    { id: "meal-breakfast", name: "Slow breakfast", time: "08:00" },
    { id: "meal-lunch", name: "Office lunch", time: "12:30" },
    { id: "meal-dinner", name: "Family dinner", time: "19:15" },
  ],
};

export const BANANA: FoodFields = {
  name: "Banana",
  category: "carb",
  icon: "other",
  kcal: 89,
  protein: 1.1,
  carb: 22.8,
  fat: 0.3,
  defaultPortionGrams: 120,
  tagIds: [],
  allergens: null,
};

export const OATS: FoodFields = {
  name: "Oats",
  category: "carb",
  icon: "grain",
  kcal: 389,
  protein: 16.9,
  carb: 66.3,
  fat: 6.9,
  defaultPortionGrams: 40,
  tagIds: [],
  allergens: null,
};

export function porridgeOf(oatsId: string): RecipeFields {
  return {
    name: "Porridge",
    ingredients: [{ foodId: oatsId, grams: 40, method: "boiled" }],
    prepMinutes: 5,
    cookMinutes: 10,
    instructions: "Simmer the oats.",
    icon: "pot",
    tagIds: ["mt-breakfast"],
  };
}

/** A library food as the builder copies it into a meal, at its default portion. */
export function placedFoodOf(food: FoodRow) {
  return {
    id: `placed-${food.id}`,
    kind: "food",
    foodId: food.id,
    name: food.name,
    icon: food.icon,
    grams: food.defaultPortionGrams,
    per100g: valuesPer100gOf(food),
  };
}

/** A library recipe as the builder copies it into a meal, with the ingredient foods given. */
export function placedRecipeOf(recipe: RecipeRow, foods: readonly FoodRow[]) {
  return {
    id: `placed-${recipe.id}`,
    kind: "recipe",
    recipeId: recipe.id,
    name: recipe.name,
    icon: recipe.icon,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    instructions: recipe.instructions,
    ingredients: foods.flatMap((food) =>
      recipe.ingredients
        .filter(({ foodId }) => foodId === food.id)
        .map(({ foodId, grams, method }) => ({
          foodId,
          name: food.name,
          grams,
          method,
          per100g: valuesPer100gOf(food),
        })),
    ),
  };
}

/** As the builder names it: each placed recipe has a UUID of its own. */
function placedRecipeUnderOwnId(recipe: RecipeRow, foods: readonly FoodRow[]) {
  return { ...placedRecipeOf(recipe, foods), id: randomUUID() };
}

function valuesPer100gOf({ kcal, protein, carb, fat }: FoodRow) {
  return { kcal, protein, carb, fat };
}

/** The meals of the day with the items in Monday's breakfast. */
export function mealPlanFilledWith(items: readonly unknown[]) {
  return {
    ...MEAL_PLAN,
    filledMeals: [{ day: "mon", mealId: "meal-breakfast", items }],
  };
}

/** Cycle phases in which only luteal changes her calories, upwards. */
export const LUTEAL_180 = {
  calorieChanges: { menstrual: 0, follicular: 0, ovulatory: 0, luteal: 180 },
};

/** A luteal extra at 21:00 under an id of its own, holding the items. */
export function lutealExtraOf(items: readonly unknown[]) {
  return {
    id: randomUUID(),
    phase: "luteal",
    name: "Extra snack",
    time: "21:00",
    items,
  };
}

/** The beginner plan with her words in the header and on the Foundation block. */
export function beginnerPlanWith(exerciseId: string, words: VersionWords) {
  const { plan } = beginnerPlan(exerciseId);
  const [foundation, ...later] = plan.blocks;

  return {
    ...programPlan(
      { ...foundation, introText: words.foundationIntro },
      ...later,
    ),
    header: {
      title: "",
      focus: words.focus,
      personalNote: words.personalNote,
    },
  };
}

export type DraftRow = {
  content: unknown;
  updatedAt: Date;
};

export type RecipeSwapRow = {
  versionNumber: number;
  day: string;
  placedRecipeId: string;
  alternativeId: string;
  swappedAt: Date;
};

export type PublicationRow = {
  number: number;
  status: string;
  publishedAt: Date | null;
  dayOne: Date | null;
};

export type ClientAdmission = { visitor: Visitor; purchase: Purchase };

type WarmUpItem = {
  id: string;
  exerciseId: string;
  sets: number;
  seconds: number;
};

type CoolDownItem = { id: string; exerciseId: string; seconds: number };

export type FilledSession = {
  rows: ReturnType<typeof exerciseRow>[];
  warmUp: WarmUpItem[];
  coolDown: { enabled: boolean; items: CoolDownItem[] };
};

const ANAS_ADMISSION: ClientAdmission = {
  visitor: ANA,
  purchase: FIRST_PURCHASE,
};

const REST_DAY = { kind: "rest" } as const;

const COACH_TIME_ZONE = "Europe/London";

const publishedSchema = z.object({ status: z.literal("published") });

export const PREFILLED_BEGINNER_SETUP: ProgramSetupRequest = {
  goal: "Lose fat",
  level: "beginner",
  trainingDays: 3,
  sessionMinutes: 60,
  language: "en",
  dailySteps: 6000,
  splitShape: "full-body",
  equipment: ["Full gym", "Dumbbells"],
};

export const BACK_SQUAT: ExerciseFields = {
  name: "Back squat",
  type: "resistance",
  unit: "reps",
  perSide: false,
  primaryMuscles: ["Quadriceps", "Glutes"],
  secondaryMuscles: ["Core"],
  equipment: ["Barbell", "Squat rack"],
  difficulty: "Intermediate",
  pattern: "squat",
  role: "main-compound",
  tags: ["Strength"],
  cues: "",
};

export type DayEntry =
  | { kind: "session"; sessionId: string }
  | { kind: "cardio"; cardioId: string }
  | { kind: "rest" };

export type SteadySegment = {
  id: string;
  kind: "steady";
  exerciseId: string;
  minutes: number;
  intensity: string;
};

export type RoundsSegment = {
  id: string;
  kind: "rounds";
  items: { id: string; exerciseId: string; workSeconds: number }[];
  easySeconds: number;
  restBetweenRoundsSeconds: number;
  rounds: number;
  intensity: string;
};

export type CardioSegment = SteadySegment | RoundsSegment;

/** An intervals segment with one thirty-second item for each given exercise, eight hard rounds. */
export function intervalsSegment(
  id: string,
  exerciseIds: readonly string[],
): RoundsSegment {
  return {
    id,
    kind: "rounds",
    items: exerciseIds.map((exerciseId, index) => ({
      id: `${id}-item-${index}`,
      exerciseId,
      workSeconds: 30,
    })),
    easySeconds: 90,
    restBetweenRoundsSeconds: 0,
    rounds: 8,
    intensity: "hard",
  };
}

export type BlockOptions = {
  id: string;
  type: string;
  weeks: number;
  rows?: unknown[];
  days?: Record<string, DayEntry>;
  cardioSegments?: CardioSegment[];
  cardioSession?: { id: string; name: string };
  warmUp?: WarmUpItem[];
  coolDown?: FilledSession["coolDown"];
};

const REST_WEEK: Record<string, DayEntry> = {
  mon: REST_DAY,
  tue: REST_DAY,
  wed: REST_DAY,
  thu: REST_DAY,
  fri: REST_DAY,
  sat: REST_DAY,
  sun: REST_DAY,
};

/** A row of the builder's wire content: one working set, on slot C unless the details say otherwise. */
export function exerciseRow(
  id: string,
  exerciseId: string,
  details: Record<string, unknown> = {},
) {
  return {
    id,
    exerciseId,
    slot: "C",
    startSets: [
      {
        id: `${id}-set-1`,
        kind: "working",
        start: { reps: { min: 8, max: 10 }, rir: 2 },
      },
    ],
    restSeconds: 90,
    lastSetTechnique: "none",
    substitutions: [] as string[],
    progression: { kind: "double" },
    cues: "",
    touched: [] as string[],
    ...details,
  };
}

/** A block of a program's plan: a rest week unless the days say otherwise, one empty session holding the given rows, and one cardio session holding the given segments. */
export function planBlock({
  id,
  type,
  weeks,
  rows = [],
  days = {},
  cardioSegments = [],
  cardioSession,
  warmUp = [],
  coolDown = { enabled: false, items: [] },
}: BlockOptions) {
  return {
    id,
    originId: id,
    type,
    weeks,
    trainingDays: 2,
    calibrationWeek: false,
    introText: "",
    clientNote: "",
    split: { shape: "full-body", name: "", text: "" },
    targetMinutes: 45,
    calendar: { ...REST_WEEK, ...days },
    sessions: [
      {
        id: `${id}-a`,
        originId: `${id}-a`,
        name: "Full Body A",
        warmUp: { items: warmUp },
        coolDown,
        rows,
      },
    ],
    cardioSessions: [
      {
        id: cardioSession?.id ?? `${id}-walk`,
        originId: cardioSession?.id ?? `${id}-walk`,
        name: cardioSession?.name ?? "Cardio",
        segments: cardioSegments,
      },
    ],
    dailySteps: 8000,
    missedDayNote: "",
  };
}

export function sessionOnTuesday(id: string): Record<string, DayEntry> {
  return { tue: { kind: "session", sessionId: `${id}-a` } };
}

/** The builder's wire content holding the given blocks and nothing else. */
export function programPlan(...blocks: ReturnType<typeof planBlock>[]) {
  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: { blocks },
    nutritionNotes: "",
    lifestyleNotes: "",
  };
}

/** A filled Foundation block of three weeks, then a Hypertrophy block beginning in week 4 whose session is still empty. */
export function filledPlan(exerciseId: string) {
  return programPlan(
    planBlock({
      id: "block-1",
      type: "foundation",
      weeks: 3,
      days: sessionOnTuesday("block-1"),
      rows: [exerciseRow("row-1", exerciseId, { slot: "A" })],
    }),
    planBlock({
      id: "block-2",
      type: "hypertrophy",
      weeks: 4,
      days: sessionOnTuesday("block-2"),
    }),
  );
}

/** The beginner plan of the spec's dated example: Foundation 4 weeks, Hypertrophy 6, Deload 1, each with a Tuesday session holding the exercise and no cardio day. */
export function beginnerPlan(exerciseId: string) {
  return programPlan(
    ...[
      { id: "foundation", type: "foundation", weeks: 4 },
      { id: "hypertrophy", type: "hypertrophy", weeks: 6 },
      { id: "deload", type: "deload", weeks: 1 },
    ].map((block) =>
      planBlock({
        ...block,
        days: sessionOnTuesday(block.id),
        rows: [exerciseRow(`${block.id}-row-1`, exerciseId, { slot: "A" })],
      }),
    ),
  );
}

function withMondayCheckIn(
  submission: OnboardingSubmission,
): OnboardingSubmission {
  const { answers } = submission;

  return {
    ...submission,
    answers: {
      ...answers,
      "nutrition-lifestyle": {
        ...answers["nutrition-lifestyle"],
        checkInDay: "Monday",
      },
    },
  };
}

/** The session a paid client signs in with, one per visitor. */
export function clientSessionOf(visitor: Visitor): AccountSession {
  const name = visitor.email.replace(/[^a-z0-9]/gi, "_");

  return {
    sessionId: `sess_program_${name}`,
    subjectId: `user_program_${name}`,
  };
}

/** One three-week Foundation block whose Tuesday session holds the given exercises and whose Friday session is empty. */
export function planWithSession(session: Partial<FilledSession>) {
  return {
    header: { title: "", focus: "", personalNote: "" },
    plan: {
      blocks: [
        {
          id: "block-1",
          originId: "block-1",
          type: "foundation",
          weeks: 3,
          trainingDays: 2,
          calibrationWeek: false,
          introText: "",
          clientNote: "",
          split: { shape: "full-body", name: "", text: "" },
          targetMinutes: 45,
          calendar: {
            mon: REST_DAY,
            tue: { kind: "session", sessionId: "session-a" },
            wed: REST_DAY,
            thu: REST_DAY,
            fri: { kind: "session", sessionId: "session-b" },
            sat: REST_DAY,
            sun: REST_DAY,
          },
          sessions: [
            {
              id: "session-a",
              originId: "session-a",
              name: "Full Body A",
              warmUp: { items: session.warmUp ?? [] },
              coolDown: session.coolDown ?? { enabled: false, items: [] },
              rows: session.rows ?? [],
            },
            {
              id: "session-b",
              originId: "session-b",
              name: "Full Body B",
              warmUp: { items: [] },
              coolDown: { enabled: false, items: [] },
              rows: [],
            },
          ],
          cardioSessions: [],
          dailySteps: 8000,
          missedDayNote: "",
        },
      ],
    },
    nutritionNotes: "",
    lifestyleNotes: "",
  };
}

export const OWN_FORMULAS_API = "/api/coach/resting-rate-formulas";

export const BUILDER_PAGE_ROUTE =
  "/pages/client-program-builder/client-program-builder";

const OWN_PROGRAM_PAGE = "/client/program";

const OWN_PROGRAM_DATA = z.object({
  program: z.object({ versions: z.array(z.object({ number: z.number() })) }),
});

const OWN_EXERCISE_PAGE = "/client/exercises";
const OWN_RECIPE_PAGE = "/client/recipes";

const OWN_VERSIONS_ADDRESS = "/api/client/program/versions";
const OWN_EXERCISE_VIDEO_ADDRESS = "/api/client/program/exercises";
const OWN_RECIPE_PHOTO_ADDRESS = "/api/client/program/recipes";

const PUBLISHING_TIME_ZONE = "Europe/London";

const UTC = "UTC";

const READING_SETUP: ProgramSetupRequest = {
  goal: "Lose fat",
  level: "beginner",
  trainingDays: 3,
  sessionMinutes: 60,
  language: "en",
  dailySteps: 6000,
  splitShape: "full-body",
  equipment: ["Full gym", "Dumbbells"],
};

export type OwnExerciseVideo = {
  exerciseId: string;
  videoId: string;
  range?: string;
};

export type OwnRecipePage = { placedRecipeId: string; version?: string };

export type OwnRecipePhoto = { recipeId: string; photoId: string };

export function coachClientPage(clientId: string): string {
  return `/coach/clients/${clientId}`;
}

export function programSetupPage(clientId: string): string {
  return `${coachClientPage(clientId)}/program/new`;
}

export function programPage(clientId: string): string {
  return `${coachClientPage(clientId)}/program`;
}

export function programBuilderPage(clientId: string): string {
  return `${coachClientPage(clientId)}/program/draft`;
}

function programDraftSaveAddress(clientId: string): string {
  return `/api/coach/clients/${clientId}/program/draft`;
}

function programPublicationAddress(clientId: string): string {
  return `/api/coach/clients/${clientId}/program/publication`;
}

function programDraftDiscardAddress(clientId: string): string {
  return `/api/coach/clients/${clientId}/program/draft/discard`;
}

function programVersionStartAddress(clientId: string): string {
  return `/api/coach/clients/${clientId}/program/versions`;
}

/**
 * The coach's steps toward a client's program, each driven through the page
 * or the request the coach portal sends, and the rows they leave behind.
 */
export class TrainingProgramsJourney {
  private readonly library: ExerciseLibraryJourney;
  private readonly foods: FoodLibraryJourney;
  private readonly recipes: RecipeLibraryJourney;

  constructor(
    private readonly rig: PlatformRig,
    private readonly onboarding: ClientOnboardingJourney,
  ) {
    this.library = new ExerciseLibraryJourney(rig);
    this.foods = new FoodLibraryJourney(rig);
    this.recipes = new RecipeLibraryJourney(rig);
  }

  /** Her client id: approved, purchase made, a draft version 1 that passes every publish rule, nothing published. */
  async clientWithPublishableDraft(
    admission: ClientAdmission,
    setup: ProgramSetupRequest = PREFILLED_BEGINNER_SETUP,
  ): Promise<string> {
    const squat = await this.library.createAccepted(COACH_SESSION, BACK_SQUAT);
    const clientId = await this.approvedClient(
      clientSessionOf(admission.visitor),
      regularSubmission(),
      admission,
    );
    await this.start(clientId, setup);
    await this.saveOverStoredDraft(clientId, filledPlan(squat.id));

    return clientId;
  }

  /** A banana, and a porridge made of oats, stored in the coach's library, and the meals of the day with both placed in Monday's breakfast. */
  async mealPlanFilledFromLibrary() {
    const banana = await this.foods.createAccepted(COACH_SESSION, BANANA);
    const oats = await this.foods.createAccepted(COACH_SESSION, OATS);
    const porridge = await this.recipes.createAccepted(
      COACH_SESSION,
      porridgeOf(oats.id),
    );

    return {
      banana,
      oats,
      porridge,
      mealPlan: mealPlanFilledWith([
        placedFoodOf(banana),
        placedRecipeOf(porridge, [oats]),
      ]),
    };
  }

  /**
   * Monday's breakfast placing a pilaf that offers a tuna bowl and a turkey
   * wrap, and a porridge that offers a rice pudding, all stored in the coach's
   * library. Only the tuna bowl holds an allergen, fish, unless the turkey of
   * the wrap is given others, or null for a food nobody checked.
   */
  async mealPlanWithSwappableRecipes(
    turkeyAllergens: FoodFields["allergens"] = [],
  ) {
    const rice = await this.storedFood("Rice", []);
    const tuna = await this.storedFood("Tuna", ["fish"]);
    const turkey = await this.storedFood("Turkey", turkeyAllergens);
    const pilaf = await this.storedRecipe("Pilaf", [rice]);
    const tunaBowl = await this.storedRecipe("Tuna bowl", [rice, tuna]);
    const turkeyWrap = await this.storedRecipe("Turkey wrap", [rice, turkey]);
    const porridge = await this.storedRecipe("Rice porridge", [rice]);
    const ricePudding = await this.storedRecipe("Rice pudding", [rice]);
    const placedTunaBowl = placedRecipeUnderOwnId(tunaBowl, [rice, tuna]);
    const placedTurkeyWrap = placedRecipeUnderOwnId(turkeyWrap, [rice, turkey]);
    const placedRicePudding = placedRecipeUnderOwnId(ricePudding, [rice]);
    const placedPilaf = {
      ...placedRecipeUnderOwnId(pilaf, [rice]),
      alternatives: [placedTunaBowl, placedTurkeyWrap],
    };
    const placedPorridge = {
      ...placedRecipeUnderOwnId(porridge, [rice]),
      alternatives: [placedRicePudding],
    };

    return {
      pilafId: placedPilaf.id,
      tunaBowlId: placedTunaBowl.id,
      turkeyWrapId: placedTurkeyWrap.id,
      ricePuddingId: placedRicePudding.id,
      mealPlan: mealPlanFilledWith([placedPilaf, placedPorridge]),
    };
  }

  /** The coach's publish request for her stored draft, at the server's clock, whatever it answers. */
  async publishStoredDraft(
    clientId: string,
    timeZone: string = COACH_TIME_ZONE,
  ): Promise<Response> {
    const [draft] = await this.draftRowsOf(clientId);

    if (!draft) {
      throw new Error("Her program holds no draft.");
    }

    return this.publish(COACH_SESSION, clientId, {
      updatedAt: draft.updatedAt.toISOString(),
      timeZone,
    });
  }

  async publishedClient(admission: ClientAdmission): Promise<string> {
    const clientId = await this.clientWithPublishableDraft(admission);
    const response = await this.publishStoredDraft(clientId);
    const answer = await response.text();

    if (
      response.status !== 200 ||
      !publishedSchema.safeParse(JSON.parse(answer)).success
    ) {
      throw new Error(
        `Publishing her version 1 answered ${response.status}: ${answer}`,
      );
    }

    return clientId;
  }

  async submittedClient(
    session: AccountSession,
    submission: OnboardingSubmission = regularSubmission(),
    { visitor, purchase }: ClientAdmission = ANAS_ADMISSION,
  ): Promise<string> {
    await this.onboarding.admit(visitor, session, purchase);
    await this.onboarding.submitWith(session, submission);

    return this.onboarding.clientIdOf(session);
  }

  async approvedClient(
    session: AccountSession,
    submission: OnboardingSubmission = regularSubmission(),
    admission: ClientAdmission = ANAS_ADMISSION,
  ): Promise<string> {
    const clientId = await this.submittedClient(session, submission, admission);
    await this.onboarding.approve(COACH_SESSION, clientId);

    return clientId;
  }

  /** A client with her session whose program holds the content as its published version 1. */
  async publishedReadingClient(
    session: AccountSession,
    content: unknown,
    admission: ClientAdmission = ANAS_ADMISSION,
  ): Promise<string> {
    const clientId = await this.approvedClient(
      session,
      regularSubmission(),
      admission,
    );
    await this.start(clientId, READING_SETUP);
    await this.saveOverStoredDraft(clientId, content);
    const [draft] = await this.draftRowsOf(clientId);

    if (!draft) {
      throw new Error("Her program holds no draft to publish.");
    }

    const response = await this.publish(COACH_SESSION, clientId, {
      updatedAt: draft.updatedAt.toISOString(),
      timeZone: PUBLISHING_TIME_ZONE,
    });

    if (response.status !== 200) {
      throw new Error(
        `Publishing her program answered ${response.status}: ${await response.text()}`,
      );
    }

    return clientId;
  }

  /**
   * Her client id: admitted and approved with a Monday check-in day, and the
   * content (the beginner plan with every block filled unless given)
   * published as version 1 at the instant, read in UTC. The clock is left
   * held at the instant.
   */
  async beginnerPlanPublishedOn(
    instant: Date,
    content?: unknown,
    texts: DraftTexts = NO_TEXTS,
  ): Promise<string> {
    const clientId = await this.approvedClient(
      clientSessionOf(ANA),
      withMondayCheckIn(regularSubmission()),
    );
    await this.rig.holdClock(instant);
    const versionOne = content ?? (await this.beginnerPlanContent());
    await this.start(clientId, PREFILLED_BEGINNER_SETUP);
    await this.saveOverStoredDraft(clientId, versionOne, texts);
    const response = await this.publishStoredDraft(clientId, UTC);

    if (response.status !== 200) {
      throw new Error(
        `Publishing her version 1 answered ${response.status}: ${await response.text()}`,
      );
    }

    return clientId;
  }

  /** The request "New version" sends, from her program page or her card. */
  startVersion(clientId: string, session: Requester): Promise<Response> {
    return this.send(session, programVersionStartAddress(clientId), {
      method: "POST",
    });
  }

  /** The page her portal's Program entry opens. */
  openOwnProgram(requester: Requester, search = ""): Promise<Response> {
    return this.send(requester, `${OWN_PROGRAM_PAGE}${search}`);
  }

  /** The numbers of the versions her Program page's data carries, in the order it carries them. */
  async ownProgramVersionNumbers(requester: Requester): Promise<number[]> {
    const response = await this.send(requester, `${OWN_PROGRAM_PAGE}.data`);
    if (!response.body) throw new Error("Her Program page sent no data.");
    const { value } = await decodeLoaderData(response.body, globalThis);
    const routes = z
      .record(z.string(), z.object({ data: z.unknown() }))
      .parse(value);
    const page = Object.values(routes)
      .map(({ data }) => OWN_PROGRAM_DATA.safeParse(data))
      .find(({ success }) => success);
    if (!page?.data) throw new Error("Her Program page's data has no program.");

    return page.data.program.versions.map(({ number }) => number);
  }

  /** Her document, of her published version without a version, else of the version as the address writes it. */
  openOwnDocument(requester: Requester, version?: string): Promise<Response> {
    const document = `${OWN_PROGRAM_PAGE}/document`;

    return this.send(
      requester,
      version === undefined ? document : `${document}/${version}`,
    );
  }

  /** The request her what-changed notice sends to dismiss one version's change note, at the version as the address writes it. */
  dismissWhatChanged(requester: Requester, version: string): Promise<Response> {
    return this.send(
      requester,
      `${OWN_VERSIONS_ADDRESS}/${version}/what-changed-dismissal`,
      { method: "POST" },
    );
  }

  /** The request her choice of an alternative sends for one day, at the version as the address writes it. */
  swapRecipe(
    requester: Requester,
    version: string,
    swap: unknown,
  ): Promise<Response> {
    return this.send(
      requester,
      `${OWN_VERSIONS_ADDRESS}/${version}/recipe-swaps`,
      {
        body: JSON.stringify(swap),
        headers: { "content-type": "application/json" },
        method: "POST",
      },
    );
  }

  /** The request that takes her swap of one day's recipe back, at the version as the address writes it. */
  undoRecipeSwap(
    requester: Requester,
    version: string,
    swap: unknown,
  ): Promise<Response> {
    return this.send(
      requester,
      `${OWN_VERSIONS_ADDRESS}/${version}/recipe-swaps`,
      {
        body: JSON.stringify(swap),
        headers: { "content-type": "application/json" },
        method: "DELETE",
      },
    );
  }

  /** Her page of one exercise, at the id as the address writes it. */
  openOwnExercise(requester: Requester, exerciseId: string): Promise<Response> {
    return this.send(requester, `${OWN_EXERCISE_PAGE}/${exerciseId}`);
  }

  /** The request her portal's player sends for one exercise's video, answered as it comes. */
  openOwnExerciseVideo(
    requester: Requester,
    { exerciseId, videoId, range }: OwnExerciseVideo,
  ): Promise<Response> {
    return this.send(
      requester,
      `${OWN_EXERCISE_VIDEO_ADDRESS}/${exerciseId}/video/${videoId}`,
      { headers: range ? { Range: range } : {} },
    );
  }

  /** Her page for a placed recipe, with whatever `version` its address names. */
  openOwnRecipe(
    requester: Requester,
    { placedRecipeId, version }: OwnRecipePage,
  ): Promise<Response> {
    const query = version === undefined ? "" : `?version=${version}`;

    return this.send(requester, `${OWN_RECIPE_PAGE}/${placedRecipeId}${query}`);
  }

  /** The request her recipe page sends for one recipe's photo, answered as it comes. */
  openOwnRecipePhoto(
    requester: Requester,
    { recipeId, photoId }: OwnRecipePhoto,
  ): Promise<Response> {
    return this.send(
      requester,
      `${OWN_RECIPE_PHOTO_ADDRESS}/${recipeId}/photo/${photoId}`,
    );
  }

  openSetup(requester: Requester, clientId: string): Promise<Response> {
    return this.send(requester, programSetupPage(clientId));
  }

  openBuilder(requester: Requester, clientId: string): Promise<Response> {
    return this.send(requester, programBuilderPage(clientId));
  }

  /** The data request the coach's browser makes when she moves to the builder. */
  openBuilderData(requester: Requester, clientId: string): Promise<Response> {
    return this.send(requester, `${programBuilderPage(clientId)}.data`);
  }

  createOwnFormula(requester: Requester, fields: unknown): Promise<Response> {
    return this.send(requester, OWN_FORMULAS_API, {
      body: JSON.stringify(fields),
      headers: { "content-type": "application/json" },
      method: "POST",
    });
  }

  async createdOwnFormula(
    requester: Requester,
    fields: unknown,
  ): Promise<OwnFormulaView> {
    const response = await this.createOwnFormula(requester, fields);

    if (response.status !== 200) {
      throw new Error(
        `Creating the formula answered ${response.status}: ${await response.text()}`,
      );
    }

    return (await response.json()).formula;
  }

  editOwnFormula(
    requester: Requester,
    formulaId: string,
    fields: unknown,
  ): Promise<Response> {
    return this.send(requester, `${OWN_FORMULAS_API}/${formulaId}`, {
      body: JSON.stringify(fields),
      headers: { "content-type": "application/json" },
      method: "PUT",
    });
  }

  deleteOwnFormula(requester: Requester, formulaId: string): Promise<Response> {
    return this.send(requester, `${OWN_FORMULAS_API}/${formulaId}`, {
      method: "DELETE",
    });
  }

  /** The coach's own formulas as the builder of a client's draft is given them. */
  async ownFormulasInBuilder(
    requester: Requester,
    clientId: string,
  ): Promise<OwnFormulaView[]> {
    const { ownFormulas } = await pageDataIn<{ ownFormulas: OwnFormulaView[] }>(
      await this.openBuilderData(requester, clientId),
      BUILDER_PAGE_ROUTE,
    );

    return ownFormulas;
  }

  /** The builder's Texts tab, at its own address. */
  openTexts(requester: Requester, clientId: string): Promise<Response> {
    return this.send(requester, `${programBuilderPage(clientId)}/texts`);
  }

  openClientPage(requester: Requester, clientId: string): Promise<Response> {
    return this.send(requester, coachClientPage(clientId));
  }

  openProgramPage(requester: Requester, clientId: string): Promise<Response> {
    return this.send(requester, programPage(clientId));
  }

  /** The coach's document of one version, at the version as the address writes it. */
  openCoachDocument(
    requester: Requester,
    clientId: string,
    version: string,
  ): Promise<Response> {
    return this.send(requester, `${programPage(clientId)}/document/${version}`);
  }

  create(
    requester: Requester,
    clientId: string,
    setup: unknown,
  ): Promise<Response> {
    return this.send(requester, programSetupPage(clientId), {
      body: JSON.stringify(setup),
      headers: { "content-type": "application/json" },
      method: "POST",
    });
  }

  /** The request the setup form itself sends, answered as route data. */
  submitSetupForm(clientId: string, setup: unknown): Promise<Response> {
    return this.send(COACH_SESSION, `${programSetupPage(clientId)}.data`, {
      body: JSON.stringify(setup),
      headers: { "content-type": "application/json" },
      method: "POST",
    });
  }

  /** The request the builder sends to save the whole draft. */
  saveDraft(
    requester: Requester,
    clientId: string,
    request: unknown,
  ): Promise<Response> {
    return this.send(requester, programDraftSaveAddress(clientId), {
      body: JSON.stringify(request),
      headers: { "content-type": "application/json" },
      method: "PUT",
    });
  }

  /** The request the builder's publish dialog sends. */
  publish(
    requester: Requester,
    clientId: string,
    request: unknown,
  ): Promise<Response> {
    return this.send(requester, programPublicationAddress(clientId), {
      body: JSON.stringify(request),
      headers: { "content-type": "application/json" },
      method: "POST",
    });
  }

  /** The request the builder's discard confirmation sends. */
  discard(requester: Requester, clientId: string): Promise<Response> {
    return this.send(requester, programDraftDiscardAddress(clientId), {
      method: "POST",
    });
  }

  async start(clientId: string, setup: ProgramSetupRequest): Promise<void> {
    const response = await this.create(COACH_SESSION, clientId, setup);

    if (response.status !== 302) {
      throw new Error(`Starting her program answered ${response.status}.`);
    }
  }

  /** Saves the content over her stored draft, as the builder does from the copy it read. */
  async saveOverStoredDraft(
    clientId: string,
    content: unknown,
    texts: DraftTexts = NO_TEXTS,
  ): Promise<void> {
    const [program] = await this.programRowsOf(clientId);
    const [draft] = await this.draftRowsOf(clientId);

    if (!program || !draft) {
      throw new Error("Her program holds no draft to save over.");
    }

    const response = await this.saveDraft(COACH_SESSION, clientId, {
      content,
      ...texts,
      level: program.level,
      language: program.language,
      updatedAt: draft.updatedAt.toISOString(),
    });

    if (response.status !== 200) {
      throw new Error(
        `Saving her draft answered ${response.status}: ${await response.text()}`,
      );
    }
  }

  /** Stores her draft as one saved before guide texts were kept: its guide texts empty. */
  async storeDraftWithoutGuideTexts(clientId: string): Promise<void> {
    const [draft] = await this.draftRowsOf(clientId);

    if (!draft) {
      throw new Error("Her program holds no draft to store.");
    }

    await this.saveOverStoredDraft(clientId, draft.content);
  }

  programRowsOf(clientId: string): Promise<ProgramRow[]> {
    return this.rig.suite.postgres.queryRows<ProgramRow>({
      sql: "select id, goal, level, language from app.programs where client_id = $1",
      values: [clientId],
    });
  }

  versionRowsOf(clientId: string): Promise<ProgramVersionRow[]> {
    return this.rig.suite.postgres.queryRows<ProgramVersionRow>({
      sql: `select versions.number, versions.status, versions.content,
          versions.guide_texts as "guideTexts",
          versions.change_note as "changeNote"
        from app.program_versions versions
        join app.programs programs on programs.id = versions.program_id
        where programs.client_id = $1
        order by versions.number`,
      values: [clientId],
    });
  }

  whatChangedDismissalRowsOf(
    clientId: string,
  ): Promise<{ versionNumber: number; dismissedAt: Date }[]> {
    return this.rig.suite.postgres.queryRows({
      sql: `select dismissals.version_number as "versionNumber",
          dismissals.dismissed_at as "dismissedAt"
        from app.program_what_changed_dismissals dismissals
        join app.programs programs on programs.id = dismissals.program_id
        where programs.client_id = $1
        order by dismissals.version_number`,
      values: [clientId],
    });
  }

  recipeSwapRowsOf(clientId: string): Promise<RecipeSwapRow[]> {
    return this.rig.suite.postgres.queryRows<RecipeSwapRow>({
      sql: `select swaps.version_number as "versionNumber",
          swaps.day::text as day,
          swaps.placed_recipe_id as "placedRecipeId",
          swaps.alternative_id as "alternativeId",
          swaps.swapped_at as "swappedAt"
        from app.program_recipe_swaps swaps
        join app.programs programs on programs.id = swaps.program_id
        where programs.client_id = $1
        order by swaps.version_number, swaps.day, swaps.placed_recipe_id`,
      values: [clientId],
    });
  }

  /** Each version's status and moments, to show a request left the versions as they were. */
  versionStampsOf(clientId: string): Promise<
    {
      number: number;
      status: string;
      updatedAt: Date;
      publishedAt: Date | null;
    }[]
  > {
    return this.rig.suite.postgres.queryRows({
      sql: `select versions.number, versions.status,
          versions.updated_at as "updatedAt",
          versions.published_at as "publishedAt"
        from app.program_versions versions
        join app.programs programs on programs.id = versions.program_id
        where programs.client_id = $1
        order by versions.number`,
      values: [clientId],
    });
  }

  draftRowsOf(clientId: string): Promise<DraftRow[]> {
    return this.rig.suite.postgres.queryRows<DraftRow>({
      sql: `select versions.content, versions.updated_at as "updatedAt"
        from app.program_versions versions
        join app.programs programs on programs.id = versions.program_id
        where programs.client_id = $1 and versions.status = 'draft'`,
      values: [clientId],
    });
  }

  /** Rows of her program's versions with when each was published and her program's day 1. */
  publicationRowsOf(clientId: string): Promise<PublicationRow[]> {
    return this.rig.suite.postgres.queryRows<PublicationRow>({
      sql: `select versions.number, versions.status,
          versions.published_at as "publishedAt", programs.day_one as "dayOne"
        from app.program_versions versions
        join app.programs programs on programs.id = versions.program_id
        where programs.client_id = $1
        order by versions.number`,
      values: [clientId],
    });
  }

  private storedFood(
    name: string,
    allergens: FoodFields["allergens"],
  ): Promise<FoodRow> {
    return this.foods.createAccepted(COACH_SESSION, {
      ...OATS,
      name,
      allergens,
    });
  }

  private storedRecipe(
    name: string,
    foods: readonly FoodRow[],
  ): Promise<RecipeRow> {
    return this.recipes.createAccepted(COACH_SESSION, {
      ...porridgeOf(""),
      name,
      ingredients: foods.map(({ id }) => ({
        foodId: id,
        grams: 40,
        method: "boiled",
      })),
    });
  }

  private async beginnerPlanContent(): Promise<unknown> {
    const squat = await this.library.createAccepted(COACH_SESSION, BACK_SQUAT);

    return beginnerPlan(squat.id);
  }

  private send(
    requester: Requester,
    target: string,
    init: RequestInit = {},
  ): Promise<Response> {
    if (requester === SIGNED_OUT) {
      return this.rig.suite.request(
        new Request(this.rig.suite.url(target), init),
      );
    }

    return this.rig.requestAs(requester, target, init);
  }
}
