import { randomUUID } from "node:crypto";

import { LibraryEquipment } from "~/bounded-contexts/programs/training-programs/domain/program/library-equipment";
import {
  BlockEditing,
  MealFilling,
  NO_CALORIE_CHANGES,
  SessionEditing,
  WEEKDAYS,
  type Block,
  type DailyTargets,
  type LibraryExercise,
  type Meal,
  type MealPlan,
  type PhaseCalorieChanges,
  type PlacedAlternative,
  type PlacedItem,
  type ProgramContent,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { ExerciseFields } from "./exercise-requests";
import type { FoodFields, FoodRequests } from "./food-requests";
import {
  APPLE,
  BANANA,
  BOILED_EGGS,
  FOOD_LIBRARY,
  RECIPE_LIBRARY,
  RICE_PILAF,
  SKYR_BOWL,
  type SampleRecipe,
} from "./nutrition-library";
import {
  PREFILLED_PROGRAM_SETUP,
  type ProgramRequests,
} from "./program-requests";
import type { ProgramRecords, StoredDraft } from "./program-records";
import type { RecipeRequests } from "./recipe-requests";
import {
  FIRST_BLOCK_SESSIONS,
  SESSION_LIBRARY,
  WARM_UP_LIBRARY,
} from "./session-library";
import type { WallClock } from "./wall-clock";

export type PublishedSeed = { publishingFrom: number; publishedBy: number };

const MAIN_LIFT_SLOT = "A";
const HELD_RULE =
  "Same weight every week while you learn the lift; add 2.5 kg once all your sets move cleanly at the RIR shown.";
const CARDIO_DAYS = ["tue", "thu"] as const;
const NUTRITION_NOTES = "Have your skyr an hour before your session.";
const BREAKFAST: Meal = { id: "breakfast", name: "Breakfast", time: "08:00" };
const LUNCH: Meal = { id: "lunch", name: "Lunch", time: "12:30" };
const DINNER: Meal = { id: "dinner", name: "Dinner", time: "19:30" };
const TYPED_DAILY_TARGETS: DailyTargets = {
  facts: { weightKg: null, heightCm: null, ageYears: 32 },
  formulaVersion: null,
  restingRateKcal: null,
  activityLevel: null,
  maintenanceKcal: null,
  adjustmentPercent: null,
  dailyCalories: 2140,
  macroShares: { protein: 30, carbs: 40, fat: 30 },
};
const MORE_IN_LUTEAL: PhaseCalorieChanges = {
  ...NO_CALORIE_CHANGES,
  luteal: 200,
};

function firstBlockOf(content: ProgramContent): Block {
  const [block] = content.plan.blocks;

  if (!block) {
    throw new Error("The draft has no block.");
  }

  return block;
}

function withFirstBlock(content: ProgramContent, block: Block): ProgramContent {
  return {
    ...content,
    plan: { blocks: [block, ...content.plan.blocks.slice(1)] },
  };
}

function sessionEditingFor(
  block: Block,
  library: readonly LibraryExercise[],
): SessionEditing {
  return new SessionEditing({
    newId: randomUUID,
    blockType: block.type,
    libraryExercises: library,
    libraryEquipment: LibraryEquipment.coveredBy(
      PREFILLED_PROGRAM_SETUP.equipment,
    ),
  });
}

function mainLiftNamed(
  name: string,
  library: readonly LibraryExercise[],
): LibraryExercise {
  const exercise = library.find((candidate) => candidate.name === name);

  if (!exercise) {
    throw new Error(`The library has no exercise named "${name}".`);
  }

  return exercise;
}

export function withFirstBlockFilled(
  content: ProgramContent,
  library: readonly LibraryExercise[],
): ProgramContent {
  const block = firstBlockOf(content);
  const editing = sessionEditingFor(block, library);
  const sessions = FIRST_BLOCK_SESSIONS.reduce(
    (current, { name, mainLift }) => {
      const session = current.find((candidate) => candidate.name === name);
      const exercise = mainLiftNamed(mainLift, library);

      if (!session) {
        throw new Error(`The draft has no session named "${name}".`);
      }

      return current.map((candidate) =>
        candidate === session
          ? editing.add(session, exercise, { slot: MAIN_LIFT_SLOT })
          : candidate,
      );
    },
    block.sessions,
  );

  return withFirstBlock(content, { ...block, sessions });
}

function withEverySessionFilled(
  block: Block,
  library: readonly LibraryExercise[],
): Block {
  const editing = sessionEditingFor(block, library);
  const sessions = block.sessions.map((session, index) => {
    const { mainLift } =
      FIRST_BLOCK_SESSIONS[index % FIRST_BLOCK_SESSIONS.length];

    return editing.add(session, mainLiftNamed(mainLift, library), {
      slot: MAIN_LIFT_SLOT,
    });
  });

  return { ...block, sessions };
}

function withEveryCardioDayRested(block: Block): Block {
  const editing = new BlockEditing({ newId: randomUUID });
  const cardioDays = (
    Object.keys(block.calendar) as (keyof Block["calendar"])[]
  ).filter((day) => block.calendar[day].kind === "cardio");

  return cardioDays.reduce(
    (current, day) => editing.blockWithDay(current, day, { kind: "rest" }),
    block,
  );
}

/** Each block's sessions take the first block's main lifts by their place. */
export function withEveryBlockFilled(
  content: ProgramContent,
  library: readonly LibraryExercise[],
): ProgramContent {
  return {
    ...content,
    plan: {
      blocks: content.plan.blocks.map((block) =>
        withEveryCardioDayRested(withEverySessionFilled(block, library)),
      ),
    },
  };
}

/** The session's rows keep one custom rule, so its weeks print the same sets. */
export function withSessionHeld(
  content: ProgramContent,
  sessionName: string,
): ProgramContent {
  const block = firstBlockOf(content);

  if (!block.sessions.some(({ name }) => name === sessionName)) {
    throw new Error(`The draft has no session named "${sessionName}".`);
  }

  return withFirstBlock(content, {
    ...block,
    sessions: block.sessions.map((session) =>
      session.name === sessionName
        ? {
            ...session,
            rows: session.rows.map((row) => ({
              ...row,
              progression: { kind: "custom", text: HELD_RULE },
            })),
          }
        : session,
    ),
  });
}

export function withCardioDaysRested(content: ProgramContent): ProgramContent {
  const editing = new BlockEditing({ newId: randomUUID });
  const block = CARDIO_DAYS.reduce(
    (current, day) => editing.blockWithDay(current, day, { kind: "rest" }),
    firstBlockOf(content),
  );

  return withFirstBlock(content, block);
}

export function withWarmUpOnEverySession(
  content: ProgramContent,
  library: readonly LibraryExercise[],
): ProgramContent {
  const [{ name }] = WARM_UP_LIBRARY;
  const exercise = mainLiftNamed(name, library);
  const block = firstBlockOf(content);

  return withFirstBlock(content, {
    ...block,
    sessions: block.sessions.map((session) => ({
      ...session,
      warmUp: {
        items: [
          { id: randomUUID(), exerciseId: exercise.id, sets: 1, seconds: 30 },
        ],
      },
    })),
  });
}

type SampleMealItem =
  (SampleRecipe & { alternatives?: readonly SampleRecipe[] }) | FoodFields;

type SampleMeals = {
  breakfast: readonly SampleMealItem[];
  lunch: readonly SampleMealItem[];
};

/** The library ids of the sample foods and recipes, by their name. */
type NutritionIds = {
  foods: ReadonlyMap<string, string>;
  recipes: ReadonlyMap<string, string>;
};

const FIRST_MEALS: SampleMeals = {
  breakfast: [
    { ...SKYR_BOWL, alternatives: [BOILED_EGGS, RICE_PILAF] },
    BANANA,
  ],
  lunch: [RICE_PILAF, APPLE],
};
const OTHER_BREAKFAST_MEALS: SampleMeals = {
  ...FIRST_MEALS,
  breakfast: [BOILED_EGGS, BANANA],
};

function idNamed(name: string, ids: ReadonlyMap<string, string>): string {
  const id = ids.get(name);

  if (!id) {
    throw new Error(`The library has no "${name}".`);
  }

  return id;
}

function valuesPer100gOf({ kcal, protein, carb, fat }: FoodFields) {
  return { kcal, protein, carb, fat };
}

function placedRecipeOf(
  sample: SampleRecipe,
  ids: NutritionIds,
): PlacedAlternative {
  return {
    id: randomUUID(),
    kind: "recipe",
    recipeId: idNamed(sample.name, ids.recipes),
    name: sample.name,
    icon: sample.icon,
    prepMinutes: sample.prepMinutes,
    cookMinutes: sample.cookMinutes,
    instructions: sample.instructions,
    ingredients: sample.ingredients.map(({ food, grams, method }) => ({
      foodId: idNamed(food.name, ids.foods),
      name: food.name,
      grams,
      method,
      per100g: valuesPer100gOf(food),
    })),
  };
}

function placedItemOf(sample: SampleMealItem, ids: NutritionIds): PlacedItem {
  if (!("ingredients" in sample)) {
    return {
      id: randomUUID(),
      kind: "food",
      foodId: idNamed(sample.name, ids.foods),
      name: sample.name,
      icon: sample.icon,
      grams: sample.defaultPortionGrams,
      per100g: valuesPer100gOf(sample),
    };
  }

  const recipe = placedRecipeOf(sample, ids);

  return sample.alternatives
    ? {
        ...recipe,
        alternatives: sample.alternatives.map((alternative) =>
          placedRecipeOf(alternative, ids),
        ),
      }
    : recipe;
}

function mealPlanOf(
  { breakfast, lunch }: SampleMeals,
  ids: NutritionIds,
): MealPlan {
  const filled = WEEKDAYS.flatMap((day) => [
    ...breakfast.map((sample) => ({ day, mealId: BREAKFAST.id, sample })),
    ...lunch.map((sample) => ({ day, mealId: LUNCH.id, sample })),
  ]);

  return filled.reduce<MealPlan>(
    (plan, { day, mealId, sample }) =>
      MealFilling.withItem(plan, { day, mealId }, placedItemOf(sample, ids)),
    { meals: [BREAKFAST, LUNCH, DINNER] },
  );
}

/** Every weekday holds the same Breakfast and Lunch; Dinner stays empty. */
export function withNutrition(
  content: ProgramContent,
  meals: SampleMeals,
  ids: NutritionIds,
): ProgramContent {
  return {
    ...content,
    nutritionNotes: NUTRITION_NOTES,
    nutrition: {
      ...content.nutrition,
      dailyTargets: TYPED_DAILY_TARGETS,
      mealPlan: mealPlanOf(meals, ids),
      cyclePhases: { calorieChanges: MORE_IN_LUTEAL },
    },
  };
}

function libraryExerciseOf(
  fields: ExerciseFields,
  id: string,
): LibraryExercise {
  return {
    id,
    name: fields.name,
    type: fields.type,
    unit: fields.unit,
    perSide: fields.perSide,
    pattern: fields.pattern,
    role: fields.role,
    primaryMuscles: [...fields.primaryMuscles],
    secondaryMuscles: [...fields.secondaryMuscles],
    equipment: [...fields.equipment],
    tags: [...fields.tags],
    cues: fields.cues,
    videoPath: null,
    archived: false,
  } as LibraryExercise;
}

type DraftFill = (
  content: ProgramContent,
  library: readonly LibraryExercise[],
) => ProgramContent;

type SeedOptions = {
  requests: ProgramRequests;
  foodRequests: FoodRequests;
  recipeRequests: RecipeRequests;
  records: ProgramRecords;
  wallClock: WallClock;
};

export class ProgramSeed {
  constructor(private readonly options: SeedOptions) {}

  async filledDraftFor(clientId: string): Promise<void> {
    await this.savedDraftFrom(clientId, (content, library) =>
      withFirstBlockFilled(content, library),
    );
  }

  // A draft with nothing left to refuse publishing, its texts as a new program has them.
  async readyDraftFor(clientId: string): Promise<void> {
    await this.savedDraftFrom(clientId, (content, library) =>
      withWarmUpOnEverySession(
        withCardioDaysRested(withFirstBlockFilled(content, library)),
        library,
      ),
    );
  }

  async publishedFor(clientId: string): Promise<PublishedSeed> {
    return this.publishedWith(clientId, (content, library) =>
      withCardioDaysRested(withFirstBlockFilled(content, library)),
    );
  }

  // As publishedFor, with the session's weeks holding the same sets, so a
  // later week's day reads as the same sets as an earlier one.
  async publishedWithSessionHeldFor(
    clientId: string,
    sessionName: string,
  ): Promise<PublishedSeed> {
    return this.publishedWith(clientId, (content, library) =>
      withSessionHeld(
        withCardioDaysRested(withFirstBlockFilled(content, library)),
        sessionName,
      ),
    );
  }

  // As publishedFor, with every block written, so the plan can be read and
  // started again from any of its blocks once the server clock moves on.
  async everyBlockPublishedFor(clientId: string): Promise<PublishedSeed> {
    return this.publishedWith(clientId, withEveryBlockFilled);
  }

  // As publishedFor, with daily targets that rise in the luteal phase, food in every day's Breakfast and
  // Lunch, two alternatives to the Breakfast recipe, and nutrition notes. Adds the food to the coach's library.
  async publishedWithNutritionFor(clientId: string): Promise<PublishedSeed> {
    const ids = await this.nutritionIds();

    return this.publishedWith(clientId, (content, library) =>
      withNutrition(
        withCardioDaysRested(withFirstBlockFilled(content, library)),
        FIRST_MEALS,
        ids,
      ),
    );
  }

  // The next version of a program published with nutrition, with another
  // recipe in every Breakfast and the rest as it was.
  async nextVersionPublishedWithOtherBreakfastFor(
    clientId: string,
  ): Promise<PublishedSeed> {
    const { requests, records } = this.options;
    const ids = await this.nutritionIds();

    await requests.startVersionAccepted(clientId);
    const draft = await records.draftOf(clientId);
    const updatedAt = await this.savedDraft(clientId, {
      ...draft,
      content: withNutrition(draft.content, OTHER_BREAKFAST_MEALS, ids),
    });

    return this.published(clientId, updatedAt);
  }

  private async publishedWith(
    clientId: string,
    fill: DraftFill,
  ): Promise<PublishedSeed> {
    return this.published(clientId, await this.savedDraftFrom(clientId, fill));
  }

  private async published(
    clientId: string,
    updatedAt: string,
  ): Promise<PublishedSeed> {
    const { requests, wallClock } = this.options;
    const publishingFrom = wallClock.read().getTime();

    await requests.publishAccepted(clientId, {
      updatedAt,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });

    return { publishingFrom, publishedBy: wallClock.read().getTime() };
  }

  private async savedDraftFrom(
    clientId: string,
    fill: DraftFill,
  ): Promise<string> {
    const { requests, records } = this.options;
    const fields = [...SESSION_LIBRARY, ...WARM_UP_LIBRARY];
    const ids = await records.exerciseIdsByName(fields.map(({ name }) => name));

    await requests.startAccepted(clientId, PREFILLED_PROGRAM_SETUP);
    const draft = await records.draftOf(clientId);
    const library = fields.map((exercise) => {
      const id = ids.get(exercise.name);

      if (!id) {
        throw new Error(
          `The library has no exercise named "${exercise.name}".`,
        );
      }

      return libraryExerciseOf(exercise, id);
    });

    return this.savedDraft(clientId, {
      ...draft,
      content: fill(draft.content, library),
    });
  }

  private savedDraft(clientId: string, draft: StoredDraft): Promise<string> {
    return this.options.requests.saveDraftAccepted(clientId, {
      ...draft,
      level: PREFILLED_PROGRAM_SETUP.level,
      language: PREFILLED_PROGRAM_SETUP.language,
    });
  }

  private async nutritionIds(): Promise<NutritionIds> {
    const { foodRequests, recipeRequests, records } = this.options;
    const foodNames = FOOD_LIBRARY.map(({ name }) => name);
    const recipeNames = RECIPE_LIBRARY.map(({ name }) => name);
    const heldFoods = await records.foodIdsByName(foodNames);
    const heldRecipes = await records.recipeIdsByName(recipeNames);

    for (const food of FOOD_LIBRARY) {
      if (!heldFoods.has(food.name)) await foodRequests.createAccepted(food);
    }
    const foods = await records.foodIdsByName(foodNames);

    for (const recipe of RECIPE_LIBRARY) {
      if (heldRecipes.has(recipe.name)) continue;
      await recipeRequests.createAccepted({
        ...recipe,
        ingredients: recipe.ingredients.map(({ food, grams, method }) => ({
          foodId: idNamed(food.name, foods),
          grams,
          method,
        })),
      });
    }

    return { foods, recipes: await records.recipeIdsByName(recipeNames) };
  }
}
