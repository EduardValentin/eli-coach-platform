import { afterEach, describe, expect, it, vi } from "vitest";

import { CalendarDay } from "./calendar-day";
import type { ClientCycleFacts } from "./client-cycle-port";
import type { ClientIdentity } from "./client-identity-port";
import type { FoodAllergensQuestion } from "./food-allergens-port";
import type { LibraryExercise } from "./library-exercise";
import type { PlacedFood } from "./meal-filling";
import type { ClientAllergens, FoodAllergens } from "./nutrition-warnings";
import { Program } from "./program";
import type { ProgramContent, Session } from "./program-content";
import type { PublishedWithWarnings } from "./program-incidents-port";
import type { DraftPublishOutcome, DraftWrite } from "./program-store-port";
import { ProgramSuggestions } from "./program-suggestions";
import type { ProgramVersionSnapshot } from "./program-version";
import { PublishProgramUseCase } from "./publish-program-use-case";
import type { ZonedDaysPort } from "./zoned-days-port";

const CREATED = new Date("2026-11-20T09:00:00.000Z");
const SAVED = new Date("2026-11-21T10:30:00.000Z");
const NOW = new Date("2026-12-04T12:00:00.000Z");
const IN_HYPERTROPHY = new Date("2027-01-04T12:00:00.000Z");
const CLIENT_ID = "client-1";
const LONDON = "Europe/London";

const ANA: ClientIdentity = {
  clientId: CLIENT_ID,
  firstName: "Ana",
  lastName: "Popescu",
  gender: "female",
};

const ANAS_CYCLE: ClientCycleFacts = {
  cycleMode: "adapted",
  lastPeriodStart: "2026-11-10",
  cycleLengthDays: 29,
};

const LUTEAL_180 = {
  calorieChanges: { menstrual: 0, follicular: 0, ovulatory: 0, luteal: 180 },
};

const HOURS_EAST_OF_UTC: Record<string, number> = {
  [LONDON]: 0,
  "Pacific/Auckland": 13,
  "America/Los_Angeles": -8,
};

/** Reads an instant's day by shifting it by a fixed offset per zone. */
class FixedOffsetZonedDaysAdapter implements ZonedDaysPort {
  readonly asked: { instant: Date; timeZone: string }[] = [];

  dayOf(instant: Date, timeZone: string): CalendarDay | null {
    this.asked.push({ instant, timeZone });
    const hours = HOURS_EAST_OF_UTC[timeZone];

    if (hours === undefined) {
      return null;
    }

    const shifted = new Date(instant.getTime() + hours * 3_600_000);

    return CalendarDay.of(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth() + 1,
      shifted.getUTCDate(),
    );
  }
}

function suggestedContent(): ProgramContent {
  let next = 0;

  return new ProgramSuggestions({
    libraryExercises: [],
    newId: () => `id-${(next += 1)}`,
  }).initialContent({
    level: "beginner",
    trainingDays: 3,
    sessionMinutes: 60,
    language: "en",
    dailySteps: 6000,
    splitShape: "full-body",
  });
}

/** The beginner plan with every day a rest day, so no day of it is empty. */
function publishableContent(): ProgramContent {
  const suggested = suggestedContent();

  return {
    ...suggested,
    plan: {
      blocks: suggested.plan.blocks.map((block) => ({
        ...block,
        calendar: Object.fromEntries(
          Object.keys(block.calendar).map((weekday) => [
            weekday,
            { kind: "rest" },
          ]),
        ) as typeof block.calendar,
      })),
    },
  };
}

function deloadFirstContent(): ProgramContent {
  const content = publishableContent();

  return {
    ...content,
    plan: { blocks: [...content.plan.blocks].reverse() },
  };
}

function draftOf(content: ProgramContent): ProgramVersionSnapshot {
  return {
    number: 1,
    status: "draft",
    content,
    guideTexts: {},
    changeNote: "",
    createdAt: CREATED,
    updatedAt: SAVED,
    publishedAt: null,
  };
}

function anasProgram(
  versions: ProgramVersionSnapshot[],
  dayOne: Date | null = null,
): Program {
  return Program.reconstitute({
    id: "program-1",
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "beginner",
    language: "en",
    createdAt: CREATED,
    updatedAt: SAVED,
    dayOne,
    versions,
  });
}

/** Version 1 of the beginner plan published on day 1, 4 December 2026, and a draft of version 2 holding the content. */
function laterDraftProgram(content: ProgramContent): Program {
  return anasProgram(
    [
      {
        ...draftOf(publishableContent()),
        status: "published",
        publishedAt: NOW,
      },
      { ...draftOf(content), number: 2 },
    ],
    NOW,
  );
}

function withoutHypertrophy(): ProgramContent {
  const content = publishableContent();

  return {
    ...content,
    plan: {
      blocks: content.plan.blocks.filter(
        (block) => block.type !== "hypertrophy",
      ),
    },
  };
}

/** Over its target only when timed as the library says: a lunge works each side in turn. */
const LONG_LUNGES: Session = {
  id: "session-1",
  originId: "session-1",
  name: "Full body A",
  warmUp: { items: [] },
  coolDown: { enabled: false, items: [] },
  rows: [
    {
      id: "row-1",
      exerciseId: "lunge",
      slot: "A",
      startSets: Array.from({ length: 20 }, (_, index) => ({
        id: `set-${index}`,
        kind: "working" as const,
        start: { reps: { min: 10, max: 10 }, rir: 2 },
      })),
      restSeconds: 60,
      lastSetTechnique: "none",
      substitutions: [],
      progression: { kind: "double" },
      cues: "",
      touched: [],
    },
  ],
};

const LUNGE: LibraryExercise = {
  id: "lunge",
  name: "Lunge",
  type: "resistance",
  unit: "reps",
  perSide: true,
  pattern: null,
  role: null,
  primaryMuscles: [],
  secondaryMuscles: [],
  equipment: [],
  tags: [],
  cues: "",
  videoPath: null,
  archived: false,
};

const ALLERGIC_TO_SESAME: ClientAllergens = {
  status: "recorded",
  known: ["sesame"],
  inOwnWords: [],
};

function placedFood(id: string, foodId: string): PlacedFood {
  return {
    id,
    kind: "food",
    foodId,
    name: foodId,
    icon: "other",
    grams: 100,
    per100g: { kcal: 100, protein: 0, carb: 0, fat: 0 },
  };
}

/** One session over its target, 11 of 14 meals empty, Monday finished off its target and tahini in two meals. */
function contentWithWarnings(): ProgramContent {
  const content = publishableContent();
  const [foundation, ...later] = content.plan.blocks;

  return {
    ...content,
    plan: {
      blocks: [
        {
          ...foundation,
          targetMinutes: 30,
          sessions: [LONG_LUNGES],
          calendar: {
            ...foundation.calendar,
            mon: { kind: "session", sessionId: LONG_LUNGES.id },
          },
        },
        ...later,
      ],
    },
    nutrition: {
      dailyTargets: {
        facts: { weightKg: null, heightCm: null, ageYears: 34 },
        formulaVersion: null,
        restingRateKcal: null,
        activityLevel: null,
        maintenanceKcal: null,
        adjustmentPercent: null,
        dailyCalories: 2000,
        macroShares: { protein: 30, carbs: 40, fat: 30 },
      },
      mealPlan: {
        meals: [
          { id: "breakfast", name: "Breakfast", time: "08:00" },
          { id: "lunch", name: "Lunch", time: "12:30" },
        ],
        filledMeals: [
          {
            day: "mon",
            mealId: "breakfast",
            items: [placedFood("mon-1", "tahini")],
          },
          {
            day: "mon",
            mealId: "lunch",
            items: [placedFood("mon-2", "yogurt")],
          },
          {
            day: "tue",
            mealId: "breakfast",
            items: [placedFood("tue-1", "tahini")],
          },
        ],
      },
    },
  };
}

type PaidPeriodStart = { clientId: string; dayOne: Date; writesBefore: number };

type Arrangement = {
  clients?: readonly ClientIdentity[];
  cycleFacts?: ClientCycleFacts;
  programs?: readonly Program[];
  storeOutcome?: DraftPublishOutcome;
  workStart?: Date | null;
  coachingEnded?: boolean;
  paidPeriodFailure?: Error;
  now?: Date;
  foodAllergens?: () => Promise<FoodAllergens>;
};

function publish({
  clients = [ANA],
  cycleFacts = ANAS_CYCLE,
  programs = [anasProgram([draftOf(publishableContent())])],
  storeOutcome = "published",
  workStart = null,
  coachingEnded = false,
  paidPeriodFailure,
  now = NOW,
  foodAllergens = async () => ({ tahini: ["sesame"], yogurt: [] }),
}: Arrangement = {}) {
  const writes: DraftWrite[] = [];
  const paidPeriodsStarted: PaidPeriodStart[] = [];
  const publicationsReported: PublishedWithWarnings[] = [];
  const uncountedWarnings: unknown[] = [];
  const clientsAskedAbout: string[] = [];
  const foodsAskedAbout: FoodAllergensQuestion[] = [];
  const zonedDaysAdapter = new FixedOffsetZonedDaysAdapter();
  const publishProgramUseCase = new PublishProgramUseCase({
    clientIdentityPort: {
      find: async (clientId) =>
        clients.find((client) => client.clientId === clientId) ?? null,
    },
    clientCyclePort: {
      factsOf: async (clientId) => {
        if (clientId !== CLIENT_ID) {
          throw new Error(`No cycle facts are arranged for ${clientId}.`);
        }

        return cycleFacts;
      },
    },
    programStorePort: {
      findByClientId: async (clientId) =>
        programs.find((program) => program.clientId === clientId) ?? null,
      publishDraft: async (write) => {
        writes.push(write);

        return storeOutcome;
      },
    },
    programWorkStartPort: {
      workStartOf: async (clientId) =>
        clientId === CLIENT_ID ? workStart : null,
    },
    coachingEndedPort: {
      hasEnded: async (clientId) => clientId === CLIENT_ID && coachingEnded,
    },
    paidCoachingPort: {
      startPaidPeriod: async (delivery) => {
        paidPeriodsStarted.push({ ...delivery, writesBefore: writes.length });

        if (paidPeriodFailure) {
          throw paidPeriodFailure;
        }
      },
    },
    zonedDaysPort: zonedDaysAdapter,
    clockPort: { now: () => now },
    clientAllergensPort: {
      allergensOf: async (clientId) => {
        clientsAskedAbout.push(clientId);

        return ALLERGIC_TO_SESAME;
      },
    },
    foodAllergensPort: {
      allergensOf: async (question) => {
        foodsAskedAbout.push(question);

        return foodAllergens();
      },
    },
    libraryExercisesPort: {
      listFor: async (coachAccountId) =>
        coachAccountId === COMMAND.coachAccountId ? [LUNGE] : [],
    },
    programIncidentsPort: {
      programPublished: (publication) => {
        publicationsReported.push(publication);
      },
      publicationWarningsNotCounted: (incident) => {
        uncountedWarnings.push(incident);
      },
    },
  });

  return {
    publishProgramUseCase,
    writes,
    zonedDaysAdapter,
    paidPeriodsStarted,
    publicationsReported,
    uncountedWarnings,
    clientsAskedAbout,
    foodsAskedAbout,
  };
}

const COMMAND = {
  clientId: CLIENT_ID,
  coachAccountId: "coach-account-1",
  expectedUpdatedAt: SAVED,
  timeZone: LONDON,
};

describe("PublishProgramUseCase", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("publishes version 1 at the clock's now, sets day 1 to it and writes it guarded by the page's copy", async () => {
    // arrange
    const { publishProgramUseCase, writes } = publish();

    // act
    const result = await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({
      status: "published",
      publication: {
        programId: "program-1",
        versionNumber: 1,
        publishedAt: NOW,
      },
    });
    expect(writes).toHaveLength(1);
    expect(writes[0].expectedUpdatedAt).toEqual(SAVED);
    expect(writes[0].program.toSnapshot()).toMatchObject({
      dayOne: NOW,
      updatedAt: NOW,
      versions: [{ number: 1, status: "published", publishedAt: NOW }],
    });
  });

  it("names the later version it published as the publication", async () => {
    // arrange
    const { publishProgramUseCase } = publish({
      programs: [
        anasProgram([
          {
            ...draftOf(publishableContent()),
            status: "published",
            publishedAt: SAVED,
          },
          { ...draftOf(publishableContent()), number: 2 },
        ]),
      ],
    });

    // act
    const result = await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(result).toMatchObject({
      status: "published",
      publication: {
        programId: "program-1",
        versionNumber: 2,
        publishedAt: NOW,
      },
    });
  });

  it("answers changed elsewhere when the store's draft moved on before the write", async () => {
    // arrange
    const { publishProgramUseCase } = publish({
      storeOutcome: "changed-elsewhere",
    });

    // act
    const result = await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({ status: "changed-elsewhere" });
  });

  it("answers changed elsewhere for a page whose copy is not the stored draft, writing nothing", async () => {
    // arrange
    const { publishProgramUseCase, writes } = publish();

    // act
    const result = await publishProgramUseCase.execute({
      ...COMMAND,
      expectedUpdatedAt: CREATED,
    });

    // assert
    expect(result).toEqual({ status: "changed-elsewhere" });
    expect(writes).toEqual([]);
  });

  it.each([
    ["an unknown client", { clients: [] }, "unknown-client"],
    ["a client with no program", { programs: [] }, "no-program"],
    [
      "a program whose version 1 is already published",
      {
        programs: [
          anasProgram([
            {
              ...draftOf(publishableContent()),
              status: "published",
              publishedAt: SAVED,
            },
          ]),
        ],
      },
      "not-a-draft",
    ],
  ] as const)(
    "answers %s, writing nothing",
    async (_case, arrangement, status) => {
      // arrange
      const { publishProgramUseCase, writes } = publish(arrangement);

      // act
      const result = await publishProgramUseCase.execute(COMMAND);

      // assert
      expect(result).toEqual({ status });
      expect(writes).toEqual([]);
    },
  );

  it("answers an invalid time zone for a zone it cannot read days in, before looking at the copy", async () => {
    // arrange
    const { publishProgramUseCase, writes } = publish();

    // act
    const result = await publishProgramUseCase.execute({
      ...COMMAND,
      expectedUpdatedAt: CREATED,
      timeZone: "Nowhere/Zone",
    });

    // assert
    expect(result).toEqual({ status: "invalid-time-zone" });
    expect(writes).toEqual([]);
  });

  it("refuses with the content refusals, writing nothing", async () => {
    // arrange
    const { publishProgramUseCase, writes } = publish({
      programs: [anasProgram([draftOf(deloadFirstContent())])],
    });

    // act
    const result = await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({
      status: "refused",
      refusals: [
        { code: "starts-with-deload", blockId: expect.any(String) },
        { code: "foundation-not-first", blockId: expect.any(String) },
      ],
      now: NOW,
    });
    expect(writes).toEqual([]);
  });

  it("refuses with every refusal together: the content ones, then her start date with when publishing opens, then her ended coaching", async () => {
    // arrange
    const workStart = new Date("2026-12-10T08:00:00.000Z");
    const { publishProgramUseCase, writes } = publish({
      programs: [anasProgram([draftOf(deloadFirstContent())])],
      workStart,
      coachingEnded: true,
    });

    // act
    const result = await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({
      status: "refused",
      refusals: [
        { code: "starts-with-deload", blockId: expect.any(String) },
        { code: "foundation-not-first", blockId: expect.any(String) },
        { code: "start-date-not-reached", opensAt: workStart },
        { code: "coaching-ended" },
      ],
      now: NOW,
    });
    expect(writes).toEqual([]);
  });

  it("asks for today and her start day in the coach's time zone and refuses while today is a day before", async () => {
    // arrange
    const workStart = new Date("2026-12-05T10:00:00.000Z");
    const { publishProgramUseCase, zonedDaysAdapter } = publish({ workStart });

    // act
    const result = await publishProgramUseCase.execute({
      ...COMMAND,
      timeZone: "America/Los_Angeles",
    });

    // assert
    expect(result).toEqual({
      status: "refused",
      refusals: [{ code: "start-date-not-reached", opensAt: workStart }],
      now: NOW,
    });
    expect(zonedDaysAdapter.asked).toEqual(
      expect.arrayContaining([
        { instant: NOW, timeZone: "America/Los_Angeles" },
        { instant: workStart, timeZone: "America/Los_Angeles" },
      ]),
    );
  });

  it("publishes once the coach's time zone has reached the day of her start date, while London has not", async () => {
    // arrange
    const workStart = new Date("2026-12-05T05:00:00.000Z");
    const { publishProgramUseCase } = publish({ workStart });

    // act
    const inAuckland = await publishProgramUseCase.execute({
      ...COMMAND,
      timeZone: "Pacific/Auckland",
    });
    const inLondon = await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(inAuckland).toMatchObject({ status: "published" });
    expect(inLondon).toEqual({
      status: "refused",
      refusals: [{ code: "start-date-not-reached", opensAt: workStart }],
      now: NOW,
    });
  });

  it("never holds a client who starts immediately or asked to start now", async () => {
    // arrange
    const { publishProgramUseCase } = publish({ workStart: null });

    // act
    const result = await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(result).toMatchObject({ status: "published" });
  });

  it("publishes for a client whose coaching has not ended, a cancelled one inside her paid period included", async () => {
    // arrange
    const { publishProgramUseCase } = publish({ coachingEnded: false });

    // act
    const result = await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(result).toMatchObject({ status: "published" });
  });

  it("refuses once her coaching has ended", async () => {
    // arrange
    const { publishProgramUseCase, writes } = publish({ coachingEnded: true });

    // act
    const result = await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({
      status: "refused",
      refusals: [{ code: "coaching-ended" }],
      now: NOW,
    });
    expect(writes).toEqual([]);
  });

  it("starts her paid period once, with her client id and the program's day 1, after the store answered published", async () => {
    // arrange
    const { publishProgramUseCase, paidPeriodsStarted } = publish();

    // act
    await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(paidPeriodsStarted).toEqual([
      { clientId: CLIENT_ID, dayOne: NOW, writesBefore: 1 },
    ]);
  });

  it.each([
    [
      "refused",
      { programs: [anasProgram([draftOf(deloadFirstContent())])] },
      COMMAND,
    ],
    [
      "not-a-draft",
      {
        programs: [
          anasProgram([
            {
              ...draftOf(publishableContent()),
              status: "published",
              publishedAt: SAVED,
            },
          ]),
        ],
      },
      COMMAND,
    ],
    ["no-program", { programs: [] }, COMMAND],
    [
      "changed-elsewhere",
      { storeOutcome: "changed-elsewhere" as const },
      COMMAND,
    ],
    ["unknown-client", { clients: [] }, COMMAND],
    ["invalid-time-zone", {}, { ...COMMAND, timeZone: "Nowhere/Zone" }],
  ] as const)(
    "starts no paid period for a publish answered %s",
    async (status, arrangement, command) => {
      // arrange
      const { publishProgramUseCase, paidPeriodsStarted } =
        publish(arrangement);

      // act
      const result = await publishProgramUseCase.execute(command);

      // assert
      expect(result.status).toBe(status);
      expect(paidPeriodsStarted).toEqual([]);
    },
  );

  it("rejects when starting her paid period rejects", async () => {
    // arrange
    const failure = new Error("subscription kept changing");
    const { publishProgramUseCase } = publish({ paidPeriodFailure: failure });

    // act
    const publishing = publishProgramUseCase.execute(COMMAND);

    // assert
    await expect(publishing).rejects.toBe(failure);
  });

  it("publishes without asking for her preferred check-in day", async () => {
    // arrange
    const { publishProgramUseCase, writes } = publish();

    // act
    const result = await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(result.status).toBe("published");
    expect(writes).toHaveLength(1);
  });

  it.each([
    ["a female client's live facts", "female", ANAS_CYCLE],
    [
      "general for a male client with an adapted profile",
      "male",
      { cycleMode: "general", lastPeriodStart: null, cycleLengthDays: null },
    ],
  ] as const)(
    "freezes %s in the version it writes",
    async (_case, gender, publishedCycle) => {
      // arrange
      const { publishProgramUseCase, writes } = publish({
        clients: [{ ...ANA, gender }],
        programs: [
          anasProgram([
            draftOf({
              ...publishableContent(),
              nutrition: { cyclePhases: LUTEAL_180 },
            }),
          ]),
        ],
      });

      // act
      await publishProgramUseCase.execute(COMMAND);

      // assert
      const [version] = writes[0].program.toSnapshot().versions;
      expect(version.content.nutrition).toEqual({
        cyclePhases: { ...LUTEAL_180, publishedCycle },
      });
    },
  );

  it("hands the aggregate today in the coach's time zone and no day 1 before the first publication", async () => {
    // arrange
    const publishing = vi.spyOn(Program.prototype, "publish");
    const { publishProgramUseCase } = publish();

    // act
    await publishProgramUseCase.execute({
      ...COMMAND,
      timeZone: "Pacific/Auckland",
    });

    // assert
    expect(publishing).toHaveBeenCalledWith(
      NOW,
      { today: CalendarDay.of(2026, 12, 5), dayOne: null },
      { ...ANAS_CYCLE, gender: "female" },
    );
  });

  it("hands the aggregate her stored day 1 read in the coach's time zone for a later version", async () => {
    // arrange
    const publishing = vi.spyOn(Program.prototype, "publish");
    const { publishProgramUseCase, zonedDaysAdapter } = publish({
      programs: [laterDraftProgram(publishableContent())],
      now: IN_HYPERTROPHY,
    });

    // act
    await publishProgramUseCase.execute({
      ...COMMAND,
      timeZone: "Pacific/Auckland",
    });

    // assert
    expect(publishing).toHaveBeenCalledWith(
      IN_HYPERTROPHY,
      {
        today: CalendarDay.of(2027, 1, 5),
        dayOne: CalendarDay.of(2026, 12, 5),
      },
      { ...ANAS_CYCLE, gender: "female" },
    );
    expect(zonedDaysAdapter.asked).toEqual(
      expect.arrayContaining([
        { instant: IN_HYPERTROPHY, timeZone: "Pacific/Auckland" },
        { instant: NOW, timeZone: "Pacific/Auckland" },
      ]),
    );
  });

  it("refuses a later version that drops a started block, naming its place, with the server's now, writing nothing", async () => {
    // arrange
    const { publishProgramUseCase, writes, paidPeriodsStarted } = publish({
      programs: [laterDraftProgram(withoutHypertrophy())],
      now: IN_HYPERTROPHY,
    });

    // act
    const result = await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(result).toEqual({
      status: "refused",
      refusals: [
        {
          code: "started-block-missing",
          originId: expect.any(String),
          place: 2,
          type: "hypertrophy",
        },
      ],
      now: IN_HYPERTROPHY,
    });
    expect(writes).toEqual([]);
    expect(paidPeriodsStarted).toEqual([]);
  });

  it("publishes a later version over the published one, keeps day 1 and starts her paid period with that unchanged day 1", async () => {
    // arrange
    const { publishProgramUseCase, writes, paidPeriodsStarted } = publish({
      programs: [laterDraftProgram(publishableContent())],
      now: IN_HYPERTROPHY,
    });

    // act
    const result = await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(result).toMatchObject({
      status: "published",
      publication: { versionNumber: 2, publishedAt: IN_HYPERTROPHY },
    });
    expect(writes[0].program.toSnapshot()).toMatchObject({
      dayOne: NOW,
      versions: [
        { number: 1, status: "superseded", publishedAt: NOW },
        { number: 2, status: "published", publishedAt: IN_HYPERTROPHY },
      ],
    });
    expect(paidPeriodsStarted).toEqual([
      { clientId: CLIENT_ID, dayOne: NOW, writesBefore: 1 },
    ]);
  });

  it("reports the publication with how many warnings of each kind it carried, asking for the allergens once", async () => {
    // arrange
    const { publishProgramUseCase, ...reported } = publish({
      programs: [anasProgram([draftOf(contentWithWarnings())])],
    });

    // act
    await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(reported.publicationsReported).toEqual([
      {
        clientId: CLIENT_ID,
        versionNumber: 1,
        warningCounts: {
          "session-over-target": 1,
          "empty-meals": 1,
          "day-off-target": 1,
          "allergen-in-food": 2,
        },
      },
    ]);
    expect(reported.clientsAskedAbout).toEqual([CLIENT_ID]);
    expect(reported.foodsAskedAbout).toEqual([
      {
        coachAccountId: COMMAND.coachAccountId,
        foodIds: ["tahini", "yogurt"],
      },
    ]);
  });

  it("reports a publication without warnings with no counts", async () => {
    // arrange
    const { publishProgramUseCase, publicationsReported } = publish();

    // act
    await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(publicationsReported).toEqual([
      { clientId: CLIENT_ID, versionNumber: 1, warningCounts: {} },
    ]);
  });

  it.each([
    ["refused", { programs: [anasProgram([draftOf(deloadFirstContent())])] }],
    ["changed-elsewhere", { storeOutcome: "changed-elsewhere" as const }],
  ] as const)(
    "reports no publication for a publish answered %s",
    async (status, arrangement) => {
      // arrange
      const { publishProgramUseCase, publicationsReported } =
        publish(arrangement);

      // act
      const result = await publishProgramUseCase.execute(COMMAND);

      // assert
      expect(result.status).toBe(status);
      expect(publicationsReported).toEqual([]);
    },
  );

  it("stays published and reports only that its warnings were not counted when the allergens cannot be read", async () => {
    // arrange
    const failure = new Error("library down");
    const { publishProgramUseCase, publicationsReported, uncountedWarnings } =
      publish({
        foodAllergens: () => Promise.reject(failure),
      });

    // act
    const result = await publishProgramUseCase.execute(COMMAND);

    // assert
    expect(result).toMatchObject({ status: "published" });
    expect(publicationsReported).toEqual([]);
    expect(uncountedWarnings).toEqual([
      { clientId: CLIENT_ID, versionNumber: 1, error: failure },
    ]);
  });
});
