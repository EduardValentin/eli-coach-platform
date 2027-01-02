import {
  ACTIVITY_LEVELS,
  BLOCK_TYPES,
  CARDIO_INTENSITIES,
  CYCLE_PHASES,
  DAILY_STEP_TARGETS,
  FORMULA_VERSIONS,
  LAST_SET_TECHNIQUES,
  ROW_FIELDS,
  SESSION_MINUTE_OPTIONS,
  SET_KINDS,
  SLOTS,
  SPLIT_SHAPES,
  GUIDE_TEXT_KEYS,
  OwnFormulaRules,
  TRAINING_DAY_OPTIONS,
  WEEKDAYS,
  type CyclePhase,
  type ProgramContent,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import { z } from "zod";

const rangeSchema = z.strictObject({ min: z.number(), max: z.number() });

const plannedSetSchema = z.strictObject({
  id: z.string(),
  kind: z.enum(SET_KINDS),
  start: z.strictObject({
    reps: rangeSchema,
    rir: z.int(),
    weightKg: z.number().optional(),
  }),
});

const weekChangesSchema = z.strictObject({
  typed: z
    .record(
      z.string(),
      z.strictObject({
        reps: rangeSchema.optional(),
        rir: z.int().optional(),
        weightKg: z.number().optional(),
      }),
    )
    .optional(),
  added: z.array(plannedSetSchema).optional(),
  removed: z.array(z.string()).optional(),
  switched: z.array(z.string()).optional(),
});

const exerciseRowSchema = z.strictObject({
  id: z.string(),
  exerciseId: z.string(),
  slot: z.enum(SLOTS),
  supersetGroup: z.string().optional(),
  startSets: z.array(plannedSetSchema),
  weekChanges: z
    .record(z.string().regex(/^[1-9]\d*$/), weekChangesSchema)
    .optional(),
  restSeconds: z.number(),
  tempo: z.string().optional(),
  lastSetTechnique: z.enum(LAST_SET_TECHNIQUES),
  substitutions: z.array(z.string()),
  progression: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("double") }),
    z.strictObject({ kind: z.literal("custom"), text: z.string() }),
  ]),
  cues: z.string(),
  touched: z.array(z.enum(ROW_FIELDS)),
});

const sessionSchema = z.strictObject({
  id: z.string(),
  originId: z.string(),
  name: z.string(),
  warmUp: z.strictObject({
    items: z.array(
      z.strictObject({
        id: z.string(),
        exerciseId: z.string(),
        sets: z.number(),
        reps: rangeSchema.optional(),
        seconds: z.number().optional(),
      }),
    ),
  }),
  coolDown: z.strictObject({
    enabled: z.boolean(),
    items: z.array(
      z.strictObject({
        id: z.string(),
        exerciseId: z.string(),
        seconds: z.number(),
      }),
    ),
  }),
  rows: z.array(exerciseRowSchema),
});

const cardioIntensitySchema = z.enum(CARDIO_INTENSITIES);

const cardioSegmentSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    id: z.string(),
    kind: z.literal("steady"),
    exerciseId: z.string(),
    minutes: z.number(),
    intensity: cardioIntensitySchema,
  }),
  z.strictObject({
    id: z.string(),
    kind: z.literal("rounds"),
    items: z.array(
      z.strictObject({
        id: z.string(),
        exerciseId: z.string(),
        workSeconds: z.number().optional(),
        reps: z.number().optional(),
      }),
    ),
    easySeconds: z.number(),
    restBetweenRoundsSeconds: z.number(),
    rounds: z.number(),
    intensity: cardioIntensitySchema,
  }),
]);

const cardioSessionSchema = z.strictObject({
  id: z.string(),
  originId: z.string(),
  name: z.string(),
  segments: z.array(cardioSegmentSchema),
});

const calendarEntrySchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("session"), sessionId: z.string() }),
  z.strictObject({ kind: z.literal("cardio"), cardioId: z.string() }),
  z.strictObject({ kind: z.literal("rest") }),
]);

const blockSchema = z.strictObject({
  id: z.string(),
  originId: z.string(),
  type: z.enum(BLOCK_TYPES),
  weeks: z.int().min(1),
  trainingDays: z.literal(TRAINING_DAY_OPTIONS),
  calibrationWeek: z.boolean(),
  introText: z.string(),
  clientNote: z.string(),
  split: z.strictObject({
    shape: z.enum(SPLIT_SHAPES),
    name: z.string(),
    text: z.string(),
  }),
  targetMinutes: z.literal(SESSION_MINUTE_OPTIONS),
  calendar: z.strictObject(
    Object.fromEntries(
      WEEKDAYS.map((day) => [day, calendarEntrySchema]),
    ) as Record<Weekday, typeof calendarEntrySchema>,
  ),
  sessions: z.array(sessionSchema),
  cardioSessions: z.array(cardioSessionSchema),
  dailySteps: z.number().refine((steps) => DAILY_STEP_TARGETS.includes(steps)),
  missedDayNote: z.string(),
});

const ownFormulaNumberSchema = z
  .number()
  .refine((value) => OwnFormulaRules.numberProblemOf(value) === undefined);

const ownFormulaSchema = z.strictObject({
  formulaId: z.uuid(),
  name: z.string(),
  weightMultiplier: ownFormulaNumberSchema,
  heightMultiplier: ownFormulaNumberSchema,
  ageMultiplier: ownFormulaNumberSchema,
  constant: ownFormulaNumberSchema,
});

const dailyTargetsSchema = z.strictObject({
  facts: z.strictObject({
    weightKg: z.number().nullable(),
    heightCm: z.number().nullable(),
    ageYears: z.number(),
  }),
  formulaVersion: z.enum(FORMULA_VERSIONS).nullable(),
  ownFormula: ownFormulaSchema.optional(),
  restingRateKcal: z.number().nullable(),
  activityLevel: z.enum(ACTIVITY_LEVELS).nullable(),
  maintenanceKcal: z.number().nullable(),
  adjustmentPercent: z.number().nullable(),
  dailyCalories: z.number().nullable(),
  macroShares: z.strictObject({
    protein: z.number(),
    carbs: z.number(),
    fat: z.number(),
  }),
});

const foodValuesPer100gSchema = z.strictObject({
  kcal: z.number(),
  protein: z.number(),
  carb: z.number(),
  fat: z.number(),
});

const placedAlternativeSchema = z.strictObject({
  id: z.string(),
  kind: z.literal("recipe"),
  recipeId: z.string(),
  name: z.string(),
  icon: z.string().nullable(),
  prepMinutes: z.number(),
  cookMinutes: z.number(),
  instructions: z.string(),
  ingredients: z.array(
    z.strictObject({
      foodId: z.string(),
      name: z.string(),
      grams: z.number(),
      method: z.string(),
      per100g: foodValuesPer100gSchema,
    }),
  ),
});

const placedRecipeSchema = placedAlternativeSchema.extend({
  ingredients: z.array(
    placedAlternativeSchema.shape.ingredients.element.extend({
      locked: z.boolean().optional(),
    }),
  ),
  servings: z.number().optional(),
  alternatives: z.array(placedAlternativeSchema).optional(),
});

const placedItemSchema = z.discriminatedUnion("kind", [
  placedRecipeSchema,
  z.strictObject({
    id: z.string(),
    kind: z.literal("food"),
    foodId: z.string(),
    name: z.string(),
    icon: z.string(),
    grams: z.number(),
    per100g: foodValuesPer100gSchema,
  }),
]);

const mealPlanSchema = z.strictObject({
  meals: z.array(
    z.strictObject({ id: z.string(), name: z.string(), time: z.string() }),
  ),
  filledMeals: z
    .array(
      z.strictObject({
        day: z.enum(WEEKDAYS),
        mealId: z.string(),
        items: z.array(placedItemSchema),
      }),
    )
    .optional(),
  phaseExtras: z
    .array(
      z.strictObject({
        id: z.string(),
        phase: z.enum(CYCLE_PHASES),
        name: z.string(),
        time: z.string(),
        items: z.array(placedItemSchema),
      }),
    )
    .optional(),
});

const cyclePhasesSchema = z.strictObject({
  calorieChanges: z.strictObject(
    Object.fromEntries(
      CYCLE_PHASES.map((phase) => [phase, z.number()]),
    ) as Record<CyclePhase, z.ZodNumber>,
  ),
  correctedCycle: z
    .strictObject({ lastPeriodStart: z.string(), cycleLengthDays: z.number() })
    .optional(),
  publishedCycle: z
    .strictObject({
      cycleMode: z.enum(["adapted", "general"]),
      lastPeriodStart: z.string().nullable(),
      cycleLengthDays: z.number().nullable(),
    })
    .optional(),
});

export const programContentSchema = z.strictObject({
  header: z.strictObject({
    title: z.string(),
    focus: z.string(),
    personalNote: z.string(),
  }),
  plan: z.strictObject({ blocks: z.array(blockSchema) }),
  nutritionNotes: z.string(),
  lifestyleNotes: z.string(),
  nutrition: z
    .strictObject({
      dailyTargets: dailyTargetsSchema.optional(),
      mealPlan: mealPlanSchema.optional(),
      cyclePhases: cyclePhasesSchema.optional(),
      dismissedWeight: z
        .strictObject({ weightKg: z.number(), recordedAt: z.string() })
        .optional(),
      refitFromCalories: z.number().optional(),
    })
    .optional(),
}) satisfies z.ZodType<ProgramContent>;

export const guideTextsSchema = z.strictObject(
  Object.fromEntries(
    GUIDE_TEXT_KEYS.map((key) => [key, z.string().optional()]),
  ) as Record<(typeof GUIDE_TEXT_KEYS)[number], z.ZodOptional<z.ZodString>>,
);
