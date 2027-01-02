import { describe, expect, it } from "vitest";

import { withFilledLunch } from "~test-support/placed-nutrition";

import {
  CREATED_AT,
  FIRST_PUBLISHED_AT,
  contentOf,
  rowOf as usedRowOf,
  snapshotOf,
} from "~test-support/version-documents";

import { BlockFilling } from "./block-filling";
import { CalendarDay } from "./calendar-day";
import type {
  ClientCoaching,
  ClientCoachingFacts,
} from "./client-coaching-port";
import type { ClientIdentity } from "./client-identity-port";
import type { ClientCycle, CyclePhaseTargets } from "./cycle-phase-targets";
import {
  DailyTargetsCalculation,
  type DailyTargets,
  type OwnFormulaCopy,
} from "./daily-targets";
import type { AllergenFacts } from "./alternative-offer";
import type { PlacedAlternative, PlacedRecipe } from "./meal-filling";
import type { MealPlan } from "./meal-plan";
import {
  planPublishedAt,
  Program,
  type ProgramSnapshot,
  type PublishDay,
} from "./program";
import type {
  Block,
  ExerciseRow,
  ProgramContent,
  Session,
} from "./program-content";
import { ProgramSetup } from "./program-setup";
import { standardGuideTexts } from "./program-texts";
import { ProgramSuggestions } from "./program-suggestions";
import type { ProgramVersionSnapshot } from "./program-version";
import type { VersionStatus } from "./vocabulary";

const NOW = new Date("2026-11-20T09:00:00.000Z");

const EMPTY_CONTENT: ProgramContent = {
  header: { title: "", focus: "", personalNote: "" },
  plan: { blocks: [] },
  nutritionNotes: "",
  lifestyleNotes: "",
};

const FACTS: ClientCoachingFacts = {
  goal: "Lose fat",
  level: "beginner",
  trainingDays: 3,
  sessionMinutes: 60,
  equipment: ["Dumbbells"],
  trainingPlace: "Gym",
  limitations: "",
};

const CLIENT: ClientIdentity = {
  clientId: "client-1",
  firstName: "Ana",
  lastName: "Popescu",
  gender: "female",
};

const CLIENT_COACHING: ClientCoaching = {
  answers: { status: "approved", coachingFacts: FACTS },
  equipmentOptions: [{ value: "Dumbbells", exclusive: false }],
  goalOptions: ["Lose fat", "Build muscle"],
};

const NOT_APPROVED: ClientCoaching = {
  ...CLIENT_COACHING,
  answers: { status: "not-approved" },
};

function version(
  number: number,
  status: VersionStatus,
): ProgramVersionSnapshot {
  return {
    number,
    status,
    content: EMPTY_CONTENT,
    guideTexts: {},
    changeNote: "",
    createdAt: NOW,
    updatedAt: NOW,
    publishedAt: null,
  };
}

function programWith(
  versions: ProgramVersionSnapshot[],
  dayOne: Date | null = null,
): Program {
  const snapshot: ProgramSnapshot = {
    id: "program-1",
    clientId: "client-1",
    goal: "Build muscle",
    level: "beginner",
    language: "en",
    createdAt: NOW,
    updatedAt: NOW,
    dayOne,
    versions,
  };

  return Program.reconstitute(snapshot);
}

describe("Program.started", () => {
  it("records the goal, level and language of the setup and the content as a version 1 draft, created now", () => {
    // arrange
    const result = ProgramSetup.from(
      {
        goal: "Lose fat",
        level: "intermediate",
        trainingDays: 3,
        sessionMinutes: 45,
        language: "ro",
        dailySteps: 6000,
        splitShape: "full-body",
        equipment: ["Dumbbells"],
      },
      CLIENT_COACHING,
    );
    if (result.status === "invalid") throw new Error("expected a valid setup");

    // act
    const program = Program.started({
      id: "program-1",
      clientId: "client-1",
      setup: result.setup,
      content: EMPTY_CONTENT,
      at: NOW,
    });

    // assert
    expect(program.toSnapshot()).toEqual({
      id: "program-1",
      clientId: "client-1",
      goal: "Lose fat",
      level: "intermediate",
      language: "ro",
      createdAt: NOW,
      updatedAt: NOW,
      dayOne: null,
      versions: [
        { ...version(1, "draft"), guideTexts: standardGuideTexts("ro") },
      ],
    });
  });
});

describe("Program draft summary", () => {
  it("summarises the draft among the program's versions", () => {
    // arrange
    const program = programWith([
      version(1, "superseded"),
      version(2, "published"),
      version(3, "draft"),
    ]);

    // act
    const summary = program.draftSummary();

    // assert
    expect(summary?.versionNumber).toBe(3);
  });

  it("has no draft summary when no version is a draft", () => {
    // arrange
    const published = programWith([version(1, "published")]);
    const empty = programWith([]);

    // act
    const summaries = [published.draftSummary(), empty.draftSummary()];

    // assert
    expect(summaries).toEqual([null, null]);
  });
});

describe("Program.eligibilityFor", () => {
  it("finds her program first, even once her coaching has ended", () => {
    // arrange
    const program = programWith([version(1, "draft")]);

    // act
    const eligibility = Program.eligibilityFor({
      client: CLIENT,
      coachingEnded: true,
      clientCoaching: CLIENT_COACHING,
      program,
    });

    // assert
    expect(eligibility).toEqual({
      status: "has-program",
      client: CLIENT,
      coachingEnded: true,
      clientCoaching: CLIENT_COACHING,
      program,
    });
  });

  it("puts ended coaching before answers that are not approved", () => {
    // arrange
    const input = {
      client: CLIENT,
      coachingEnded: true,
      clientCoaching: NOT_APPROVED,
      program: null,
    };

    // act
    const eligibility = Program.eligibilityFor(input);

    // assert
    expect(eligibility.status).toBe("coaching-ended");
  });

  it("waits for her answers to be approved", () => {
    // arrange
    const input = {
      client: CLIENT,
      coachingEnded: false,
      clientCoaching: NOT_APPROVED,
      program: null,
    };

    // act
    const eligibility = Program.eligibilityFor(input);

    // assert
    expect(eligibility.status).toBe("not-approved");
  });

  it("lets the coach start a program for an approved client in coaching, from her coaching facts", () => {
    // arrange
    const input = {
      client: CLIENT,
      coachingEnded: false,
      clientCoaching: CLIENT_COACHING,
      program: null,
    };

    // act
    const eligibility = Program.eligibilityFor(input);

    // assert
    expect(eligibility).toEqual({
      status: "eligible",
      client: CLIENT,
      coachingEnded: false,
      clientCoaching: CLIENT_COACHING,
      coachingFacts: FACTS,
    });
  });
});

const LATER = new Date("2026-11-21T10:30:00.000Z");

function targetsAtTenBelow(): DailyTargets {
  const calculation = new DailyTargetsCalculation({
    weightKg: 70.6,
    heightCm: 180,
    ageYears: 34,
    gender: "female",
    activityLevel: "Active",
  });

  return calculation.withAdjustment(calculation.shown(undefined), -10);
}

const FIRST_PUBLISH_DAY: PublishDay = {
  today: CalendarDay.of(2026, 11, 21),
  dayOne: null,
};

const ADAPTED_CYCLE: ClientCycle = {
  gender: "female",
  cycleMode: "adapted",
  lastPeriodStart: "2026-11-02",
  cycleLengthDays: 29,
};

const CYCLE_PHASES: CyclePhaseTargets = {
  calorieChanges: { menstrual: 0, follicular: 0, ovulatory: 0, luteal: 180 },
  correctedCycle: { lastPeriodStart: "2026-11-20", cycleLengthDays: 31 },
};

function threeMeals(): MealPlan {
  return {
    meals: [
      { id: "meal-1", name: "Breakfast", time: "08:00" },
      { id: "meal-2", name: "Lunch", time: "12:30" },
      { id: "meal-3", name: "Dinner", time: "19:30" },
    ],
  };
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

function withFirstBlock(
  content: ProgramContent,
  change: (block: Block) => Block,
): ProgramContent {
  const [first, ...others] = content.plan.blocks;

  return { ...content, plan: { blocks: [change(first), ...others] } };
}

describe("Program saveDraft", () => {
  it("replaces the draft's content and takes the level and language while version 1 is a draft, saved now", () => {
    // arrange
    const program = programWith([version(1, "draft")]);
    const content = suggestedContent();

    // act
    const saving = program.saveDraft({
      content,
      guideTexts: {},
      changeNote: "",
      level: "advanced",
      language: "ro",
      at: LATER,
    });

    // assert
    if (saving.status !== "saved") throw new Error("expected a saved draft");
    expect(saving.program.toSnapshot()).toMatchObject({
      level: "advanced",
      language: "ro",
      createdAt: NOW,
      updatedAt: LATER,
      versions: [
        {
          number: 1,
          status: "draft",
          content,
          createdAt: NOW,
          updatedAt: LATER,
        },
      ],
    });
    expect(saving.program.draft()).toEqual({
      versionNumber: 1,
      content,
      guideTexts: {},
      changeNote: "",
      updatedAt: LATER,
    });
  });

  it("saves a plan with sequence problems, which only stop publishing", () => {
    // arrange
    const program = programWith([version(1, "draft")]);
    const content = suggestedContent();
    const deloadFirst = {
      ...content,
      plan: { blocks: [...content.plan.blocks].reverse() },
    };

    // act
    const saving = program.saveDraft({
      content: deloadFirst,
      guideTexts: {},
      changeNote: "",
      level: "beginner",
      language: "en",
      at: LATER,
    });

    // assert
    expect(saving.status).toBe("saved");
  });

  it("changes only the draft among the program's versions", () => {
    // arrange
    const program = programWith([version(1, "published"), version(2, "draft")]);
    const content = suggestedContent();

    // act
    const saving = program.saveDraft({
      content,
      guideTexts: {},
      changeNote: "",
      level: "beginner",
      language: "en",
      at: LATER,
    });

    // assert
    if (saving.status !== "saved") throw new Error("expected a saved draft");
    expect(saving.program.toSnapshot().versions).toEqual([
      version(1, "published"),
      { ...version(2, "draft"), content, updatedAt: LATER },
    ]);
  });

  it("refuses a save when no version is a draft", () => {
    // arrange
    const program = programWith([version(1, "published")]);

    // act
    const saving = program.saveDraft({
      content: suggestedContent(),
      guideTexts: {},
      changeNote: "",
      level: "beginner",
      language: "en",
      at: LATER,
    });

    // assert
    expect(saving).toEqual({ status: "not-a-draft" });
  });

  it("refuses a change of level or language once version 1 is no longer the draft", () => {
    // arrange
    const program = programWith([version(1, "published"), version(2, "draft")]);

    // act
    const savings = [
      program.saveDraft({
        content: suggestedContent(),
        guideTexts: {},
        changeNote: "",
        level: "advanced",
        language: "en",
        at: LATER,
      }),
      program.saveDraft({
        content: suggestedContent(),
        guideTexts: {},
        changeNote: "",
        level: "beginner",
        language: "ro",
        at: LATER,
      }),
    ];

    // assert
    expect(savings).toEqual([
      { status: "level-and-language-fixed" },
      { status: "level-and-language-fixed" },
    ]);
  });

  it("refuses a Deload that is not one week long", () => {
    // arrange
    const program = programWith([version(1, "draft")]);
    const content = suggestedContent();
    const longDeload = {
      ...content,
      plan: {
        blocks: content.plan.blocks.map((block) =>
          block.type === "deload" ? { ...block, weeks: 2 } : block,
        ),
      },
    };

    // act
    const saving = program.saveDraft({
      content: longDeload,
      guideTexts: {},
      changeNote: "",
      level: "beginner",
      language: "en",
      at: LATER,
    });

    // assert
    expect(saving).toEqual({ status: "not-well-formed" });
  });

  it("refuses a day naming a session or cardio day its block does not hold", () => {
    // arrange
    const program = programWith([version(1, "draft")]);
    const content = suggestedContent();
    const unknownSession = withFirstBlock(content, (block) => ({
      ...block,
      calendar: { ...block.calendar, sun: { kind: "session", sessionId: "x" } },
    }));
    const unknownCardio = withFirstBlock(content, (block) => ({
      ...block,
      calendar: { ...block.calendar, sun: { kind: "cardio", cardioId: "x" } },
    }));
    const otherBlocksSession = withFirstBlock(content, (block) => ({
      ...block,
      calendar: {
        ...block.calendar,
        sun: {
          kind: "session",
          sessionId: content.plan.blocks[1].sessions[0].id,
        },
      },
    }));

    // act
    const savings = [unknownSession, unknownCardio, otherBlocksSession].map(
      (changed) =>
        program.saveDraft({
          content: changed,
          guideTexts: {},
          changeNote: "",
          level: "beginner",
          language: "en",
          at: LATER,
        }),
    );

    // assert
    expect(savings).toEqual(savings.map(() => ({ status: "not-well-formed" })));
  });

  it("saves daily targets that add up with the draft", () => {
    // arrange
    const program = programWith([version(1, "draft")]);
    const content: ProgramContent = {
      ...suggestedContent(),
      nutrition: { dailyTargets: targetsAtTenBelow() },
    };

    // act
    const saving = program.saveDraft({
      content,
      guideTexts: {},
      changeNote: "",
      level: "beginner",
      language: "en",
      at: LATER,
    });

    // assert
    if (saving.status !== "saved") throw new Error("expected a saved draft");
    expect(saving.program.draft()?.content.nutrition).toEqual({
      dailyTargets: targetsAtTenBelow(),
    });
  });

  it("refuses daily targets whose calories are not what the maintenance and the percentage give", () => {
    // arrange
    const program = programWith([version(1, "draft")]);
    const content: ProgramContent = {
      ...suggestedContent(),
      nutrition: {
        dailyTargets: { ...targetsAtTenBelow(), dailyCalories: 2094 },
      },
    };

    // act
    const saving = program.saveDraft({
      content,
      guideTexts: {},
      changeNote: "",
      level: "beginner",
      language: "en",
      at: LATER,
    });

    // assert
    expect(saving).toEqual({ status: "not-well-formed" });
  });

  it("saves the meals of the day with the draft", () => {
    // arrange
    const program = programWith([version(1, "draft")]);
    const content: ProgramContent = {
      ...suggestedContent(),
      nutrition: { mealPlan: threeMeals() },
    };

    // act
    const saving = program.saveDraft({
      content,
      guideTexts: {},
      changeNote: "",
      level: "beginner",
      language: "en",
      at: LATER,
    });

    // assert
    if (saving.status !== "saved") throw new Error("expected a saved draft");
    expect(saving.program.draft()?.content.nutrition).toEqual({
      mealPlan: threeMeals(),
    });
  });

  it("refuses two meals at one time", () => {
    // arrange
    const program = programWith([version(1, "draft")]);
    const [breakfast, lunch, dinner] = threeMeals().meals;
    const content: ProgramContent = {
      ...suggestedContent(),
      nutrition: {
        mealPlan: {
          meals: [breakfast, lunch, { ...dinner, time: lunch.time }],
        },
      },
    };

    // act
    const saving = program.saveDraft({
      content,
      guideTexts: {},
      changeNote: "",
      level: "beginner",
      language: "en",
      at: LATER,
    });

    // assert
    expect(saving).toEqual({ status: "not-well-formed" });
  });
});

describe("Program draft", () => {
  it("reads the draft with its version number, content and when it was last saved", () => {
    // arrange
    const program = programWith([
      version(1, "published"),
      { ...version(2, "draft"), updatedAt: LATER },
    ]);

    // act
    const draft = program.draft();

    // assert
    expect(draft).toEqual({
      versionNumber: 2,
      content: EMPTY_CONTENT,
      guideTexts: {},
      changeNote: "",
      updatedAt: LATER,
    });
  });

  it("has no draft when no version is a draft", () => {
    // arrange
    const program = programWith([version(1, "published")]);

    // act
    const draft = program.draft();

    // assert
    expect(draft).toBeNull();
  });
});

describe("Program draftUsage", () => {
  it("names, for the coach, the exercises its draft uses under the program and the draft's version number", () => {
    // arrange
    const content = withFirstBlock(suggestedContent(), (block) => ({
      ...block,
      cardioSessions: block.cardioSessions.map((cardio) => ({
        ...cardio,
        segments: cardio.segments.map((segment) => ({
          ...segment,
          exerciseId: "bike",
        })),
      })),
    }));
    const program = programWith([
      version(1, "published"),
      { ...version(2, "draft"), content },
    ]);

    // act
    const usage = program.draftUsage("coach-account-1");

    // assert
    expect(usage).toEqual({
      coachAccountId: "coach-account-1",
      programId: "program-1",
      versionNumber: 2,
      exerciseIds: ["bike"],
    });
  });

  it("names nothing when no version is a draft", () => {
    // arrange
    const program = programWith([version(1, "published")]);

    // act
    const usage = program.draftUsage("coach-account-1");

    // assert
    expect(usage).toBeNull();
  });
});

describe("Program draftNutritionUsage", () => {
  it("names, for the coach, the foods and recipes its draft places under the program and the draft's version number", () => {
    // arrange
    const program = programWith([
      version(1, "published"),
      { ...version(2, "draft"), content: withFilledLunch(suggestedContent()) },
    ]);

    // act
    const usage = program.draftNutritionUsage("coach-account-1");

    // assert
    expect(usage).toEqual({
      coachAccountId: "coach-account-1",
      programId: "program-1",
      versionNumber: 2,
      foodIds: ["banana", "oats"],
      recipeIds: ["porridge"],
    });
  });

  it("names nothing when no version is a draft", () => {
    // arrange
    const program = programWith([version(1, "published")]);

    // act
    const usage = program.draftNutritionUsage("coach-account-1");

    // assert
    expect(usage).toBeNull();
  });
});

describe("Program publish", () => {
  it("publishes version 1 at the given instant and sets day 1 to it", () => {
    // arrange
    const program = programWith([
      { ...version(1, "draft"), content: publishableContent() },
    ]);

    // act
    const publishing = program.publish(LATER, FIRST_PUBLISH_DAY, ADAPTED_CYCLE);

    // assert
    if (publishing.status !== "published") {
      throw new Error("expected a published program");
    }
    expect(publishing.program.toSnapshot()).toMatchObject({
      createdAt: NOW,
      updatedAt: LATER,
      dayOne: LATER,
      versions: [
        {
          number: 1,
          status: "published",
          createdAt: NOW,
          updatedAt: LATER,
          publishedAt: LATER,
        },
      ],
    });
    expect(publishing.program.draft()).toBeNull();
  });

  it("keeps the day 1 the program already has", () => {
    // arrange
    const program = programWith(
      [{ ...version(1, "draft"), content: publishableContent() }],
      NOW,
    );

    // act
    const publishing = program.publish(LATER, FIRST_PUBLISH_DAY, ADAPTED_CYCLE);

    // assert
    if (publishing.status !== "published") {
      throw new Error("expected a published program");
    }
    expect(publishing.program.toSnapshot().dayOne).toEqual(NOW);
  });

  it("freezes the cycle in use beside what the coach entered in the draft's cycle phases", () => {
    // arrange
    const content: ProgramContent = {
      ...publishableContent(),
      nutrition: { mealPlan: threeMeals(), cyclePhases: CYCLE_PHASES },
    };
    const program = programWith([{ ...version(1, "draft"), content }]);

    // act
    const publishing = program.publish(LATER, FIRST_PUBLISH_DAY, ADAPTED_CYCLE);

    // assert
    if (publishing.status !== "published") {
      throw new Error("expected a published program");
    }
    expect(publishing.program.toSnapshot().versions[0].content).toEqual({
      ...content,
      nutrition: {
        mealPlan: threeMeals(),
        cyclePhases: {
          ...CYCLE_PHASES,
          publishedCycle: {
            cycleMode: "adapted",
            lastPeriodStart: "2026-11-20",
            cycleLengthDays: 31,
          },
        },
      },
    });
    expect(program.draft()?.content).toEqual(content);
  });

  it.each<[string, ProgramContent["nutrition"]]>([
    ["no nutrition", undefined],
    ["meals and no cycle phases", { mealPlan: threeMeals() }],
  ])("publishes a draft with %s as it is", (_case, nutrition) => {
    // arrange
    const content: ProgramContent = {
      ...publishableContent(),
      ...(nutrition && { nutrition }),
    };
    const program = programWith([{ ...version(1, "draft"), content }]);

    // act
    const publishing = program.publish(LATER, FIRST_PUBLISH_DAY, ADAPTED_CYCLE);

    // assert
    if (publishing.status !== "published") {
      throw new Error("expected a published program");
    }
    expect(publishing.program.toSnapshot().versions[0].content).toStrictEqual(
      content,
    );
  });

  it("answers not-a-draft for a second publish and for a save after publishing", () => {
    // arrange
    const publishing = programWith([
      { ...version(1, "draft"), content: publishableContent() },
    ]).publish(LATER, FIRST_PUBLISH_DAY, ADAPTED_CYCLE);
    if (publishing.status !== "published") {
      throw new Error("expected a published program");
    }

    // act
    const secondPublishing = publishing.program.publish(
      LATER,
      FIRST_PUBLISH_DAY,
      ADAPTED_CYCLE,
    );
    const saving = publishing.program.saveDraft({
      content: publishableContent(),
      guideTexts: {},
      changeNote: "",
      level: "beginner",
      language: "en",
      at: LATER,
    });

    // assert
    expect(secondPublishing).toEqual({ status: "not-a-draft" });
    expect(saving).toEqual({ status: "not-a-draft" });
  });

  it("answers refused with the content refusals and publishes nothing", () => {
    // arrange
    const content = suggestedContent();
    const program = programWith([
      {
        ...version(1, "draft"),
        content: {
          ...content,
          plan: { blocks: [...content.plan.blocks].reverse() },
        },
      },
    ]);

    // act
    const publishing = program.publish(LATER, FIRST_PUBLISH_DAY, ADAPTED_CYCLE);

    // assert
    expect(publishing).toEqual({
      status: "refused",
      refusals: expect.arrayContaining([
        { code: "starts-with-deload", blockId: expect.any(String) },
        { code: "foundation-not-first", blockId: expect.any(String) },
      ]),
    });
    expect(program.draft()?.updatedAt).toEqual(NOW);
  });

  it("refuses a plan with no blocks", () => {
    // arrange
    const program = programWith([version(1, "draft")]);

    // act
    const publishing = program.publish(LATER, FIRST_PUBLISH_DAY, ADAPTED_CYCLE);

    // assert
    expect(publishing).toEqual({
      status: "refused",
      refusals: [{ code: "no-blocks" }],
    });
  });
});

describe("Program draftDiscard", () => {
  it.each<[string, string, ProgramVersionSnapshot[]]>([
    ["whole-program", "a lone draft of version 1", [version(1, "draft")]],
    [
      "draft-only",
      "a draft beside a published version",
      [version(1, "published"), version(2, "draft")],
    ],
    [
      "draft-only",
      "a draft beside a superseded and a published version",
      [version(1, "superseded"), version(2, "published"), version(3, "draft")],
    ],
    ["none", "a published version and no draft", [version(1, "published")]],
    ["none", "no version", []],
  ])("answers %s for %s", (expected, _case, versions) => {
    // arrange
    const program = programWith(versions);

    // act
    const discard = program.draftDiscard();

    // assert
    expect(discard).toBe(expected);
  });
});

function publishableContent(): ProgramContent {
  return withFirstBlock(suggestedContent(), (block) => ({
    ...block,
    calendar: {
      mon: { kind: "rest" },
      tue: { kind: "rest" },
      wed: { kind: "rest" },
      thu: { kind: "rest" },
      fri: { kind: "rest" },
      sat: { kind: "rest" },
      sun: { kind: "rest" },
    },
  }));
}

describe("Program publishedPlan", () => {
  it("reads the published version's number, its publish time, day 1 and its blocks in plan order", () => {
    // arrange
    const content = suggestedContent();
    const program = programWith(
      [{ ...version(1, "published"), content, publishedAt: LATER }],
      LATER,
    );

    // act
    const plan = program.publishedPlan();

    // assert
    expect(plan).toEqual({
      versionNumber: 1,
      publishedAt: LATER,
      dayOne: LATER,
      blocks: content.plan.blocks.map(({ id, type, weeks }) => ({
        id,
        type,
        weeks,
        written: false,
        filled: false,
      })),
    });
    expect(plan?.blocks.length).toBeGreaterThan(0);
  });

  it("marks a block written once a session its calendar schedules holds an exercise", () => {
    // arrange
    const content = withFirstBlock(suggestedContent(), (block) => {
      const [first, ...others] = block.sessions;

      return {
        ...block,
        sessions: [
          {
            ...first,
            rows: [
              {
                id: "row-1",
                exerciseId: "squat",
                slot: "A" as const,
                startSets: [],
                restSeconds: 60,
                lastSetTechnique: "none" as const,
                substitutions: [],
                progression: { kind: "double" as const },
                cues: "",
                touched: [],
              },
            ],
          },
          ...others,
        ],
        calendar: {
          ...block.calendar,
          mon: { kind: "session" as const, sessionId: first.id },
        },
      };
    });
    const program = programWith(
      [{ ...version(1, "published"), content, publishedAt: LATER }],
      LATER,
    );

    // act
    const written = program.publishedPlan()?.blocks.map((b) => b.written);

    // assert
    expect(written?.[0]).toBe(true);
    expect(written?.slice(1).every((value) => !value)).toBe(true);
  });

  it("reads the published version's plan and content together, and nothing while only a draft exists", () => {
    // arrange
    const content = suggestedContent();
    const published = programWith(
      [{ ...version(1, "published"), content, publishedAt: LATER }],
      LATER,
    );
    const draftOnly = programWith([version(1, "draft")]);

    // act
    const readings = [
      published.publishedReading(),
      draftOnly.publishedReading(),
    ];

    // assert
    expect(readings).toEqual([
      {
        plan: published.publishedPlan(),
        content,
        guideTexts: {},
        changeNote: "",
      },
      null,
    ]);
  });

  it("reads nothing for a published version of a program without day 1", () => {
    // arrange
    const program = programWith([
      {
        ...version(1, "published"),
        content: suggestedContent(),
        publishedAt: LATER,
      },
    ]);

    // act
    const reading = program.publishedReading();

    // assert
    expect(reading).toBeNull();
  });

  it("reads nothing while version 1 is still a draft", () => {
    // arrange
    const program = programWith([version(1, "draft")]);

    // act
    const plan = program.publishedPlan();

    // assert
    expect(plan).toBeNull();
  });
});

describe("planPublishedAt", () => {
  it("dates a version without day 1 from the instant it is read at", () => {
    // arrange
    const content = suggestedContent();

    // act
    const plan = planPublishedAt(
      { versionNumber: 1, content, dayOne: null },
      LATER,
    );

    // assert
    expect(plan.versionNumber).toBe(1);
    expect(plan.publishedAt).toEqual(LATER);
    expect(plan.dayOne).toEqual(LATER);
  });

  it("keeps the program's day 1", () => {
    // arrange
    const content = suggestedContent();

    // act
    const plan = planPublishedAt(
      { versionNumber: 2, content, dayOne: NOW },
      LATER,
    );

    // assert
    expect(plan.dayOne).toEqual(NOW);
    expect(plan.publishedAt).toEqual(LATER);
  });

  it("reads each block of the plan with its id, type, weeks and whether it is written and filled", () => {
    // arrange
    const content = suggestedContent();

    // act
    const plan = planPublishedAt(
      { versionNumber: 1, content, dayOne: null },
      LATER,
    );

    // assert
    expect(plan.blocks).toEqual(
      content.plan.blocks.map((block) => ({
        id: block.id,
        type: block.type,
        weeks: block.weeks,
        written: BlockFilling.isWritten(block),
        filled: BlockFilling.isFilled(block),
      })),
    );
    expect(plan.blocks.length).toBeGreaterThan(0);
  });
});

describe("Program publishedExerciseIds", () => {
  function contentWith(block: Partial<Block>): ProgramContent {
    return {
      ...EMPTY_CONTENT,
      plan: {
        blocks: [{ sessions: [], cardioSessions: [], ...block } as Block],
      },
    };
  }

  function sessionWith(overrides: Partial<Session>): Session {
    return {
      id: "session-1",
      originId: "session-1",
      name: "Full body",
      warmUp: { items: [] },
      coolDown: { enabled: false, items: [] },
      rows: [],
      ...overrides,
    };
  }

  function rowOf(exerciseId: string, substitutions: string[] = []) {
    return {
      id: `row-${exerciseId}`,
      exerciseId,
      slot: "A",
      startSets: [],
      restSeconds: 60,
      lastSetTechnique: "none",
      substitutions,
      progression: { kind: "double" },
      cues: "",
      touched: [],
    } satisfies ExerciseRow;
  }

  function publishedProgramUsing(block: Partial<Block>): Program {
    return programWith(
      [
        {
          ...version(1, "published"),
          content: contentWith(block),
          publishedAt: LATER,
        },
      ],
      LATER,
    );
  }

  it.each<[string, Partial<Block>]>([
    ["a session row", { sessions: [sessionWith({ rows: [rowOf("used")] })] }],
    [
      "a substitution",
      { sessions: [sessionWith({ rows: [rowOf("main", ["used"])] })] },
    ],
    [
      "a warm-up",
      {
        sessions: [
          sessionWith({
            warmUp: {
              items: [{ id: "w1", exerciseId: "used", sets: 1, seconds: 30 }],
            },
          }),
        ],
      },
    ],
    [
      "a cool-down",
      {
        sessions: [
          sessionWith({
            coolDown: {
              enabled: true,
              items: [{ id: "c1", exerciseId: "used", seconds: 30 }],
            },
          }),
        ],
      },
    ],
    [
      "a cardio segment",
      {
        cardioSessions: [
          {
            id: "cardio-1",
            originId: "cardio-1",
            name: "Easy cardio",
            segments: [
              {
                id: "s1",
                kind: "steady",
                exerciseId: "used",
                minutes: 30,
                intensity: "easy",
              },
            ],
          },
        ],
      },
    ],
  ])("holds an exercise the published version uses in %s", (_place, block) => {
    // arrange
    const program = publishedProgramUsing(block);

    // act
    const ids = program.publishedExerciseIds();

    // assert
    expect(ids.has("used")).toBe(true);
  });

  it("holds nothing for a program with only a draft", () => {
    // arrange
    const program = programWith([
      {
        ...version(1, "draft"),
        content: contentWith({
          sessions: [sessionWith({ rows: [rowOf("drafted")] })],
        }),
      },
    ]);

    // act
    const ids = program.publishedExerciseIds();

    // assert
    expect(ids.size).toBe(0);
  });

  it("holds what a superseded and the published version use, and not what only the draft uses", () => {
    // arrange
    const versionUsing = (
      number: number,
      status: VersionStatus,
      exerciseId: string,
    ): ProgramVersionSnapshot => ({
      ...version(number, status),
      content: contentWith({
        sessions: [sessionWith({ rows: [rowOf(exerciseId)] })],
      }),
    });
    const program = programWith(
      [
        versionUsing(1, "superseded", "old"),
        versionUsing(2, "published", "current"),
        versionUsing(3, "draft", "drafted"),
      ],
      LATER,
    );

    // act
    const ids = program.publishedExerciseIds();

    // assert
    expect([...ids].sort()).toEqual(["current", "old"]);
  });
});

describe("Program published recipes", () => {
  function porridgeOf(
    grams: number,
    alternatives: PlacedAlternative[] = [],
  ): PlacedRecipe {
    return {
      id: "item-porridge",
      kind: "recipe",
      recipeId: "porridge",
      name: "Porridge",
      icon: "pot",
      prepMinutes: 5,
      cookMinutes: 10,
      instructions: "",
      ingredients: [
        {
          foodId: "oats",
          name: "Oats",
          grams,
          method: "boiled",
          per100g: { kcal: 380, protein: 13, carb: 68, fat: 7 },
        },
      ],
      ...(alternatives.length > 0 && { alternatives }),
    };
  }

  function contentPlacing(...items: PlacedRecipe[]): ProgramContent {
    return {
      ...EMPTY_CONTENT,
      nutrition: {
        mealPlan: {
          meals: [{ id: "breakfast", name: "Breakfast", time: "08:00" }],
          filledMeals: [{ day: "mon", mealId: "breakfast", items }],
        },
      },
    };
  }

  const OLD_SOUP: PlacedRecipe = {
    ...porridgeOf(50),
    id: "item-soup",
    recipeId: "soup",
  };
  const DRAFTED_SALAD: PlacedRecipe = {
    ...porridgeOf(50),
    id: "item-salad",
    recipeId: "salad",
  };
  const CURRY_ALTERNATIVE: PlacedAlternative = {
    ...porridgeOf(50),
    id: "alternative-curry",
    recipeId: "curry",
  };

  const PROGRAM = programWith(
    [
      {
        ...version(1, "superseded"),
        publishedAt: NOW,
        content: contentPlacing(porridgeOf(40), OLD_SOUP),
      },
      {
        ...version(2, "published"),
        publishedAt: LATER,
        content: contentPlacing(porridgeOf(60, [CURRY_ALTERNATIVE])),
      },
      {
        ...version(3, "draft"),
        content: contentPlacing(porridgeOf(80), DRAFTED_SALAD),
      },
    ],
    NOW,
  );

  it.each([
    ["the version asked for", "item-porridge", 1, 40],
    ["the newest published version", "item-porridge", null, 60],
    ["the newest version that holds it", "item-soup", null, 50],
  ])(
    "reads a placed recipe with the grams of %s",
    (_case, placedRecipeId, versionNumber, grams) => {
      // act
      const recipe = PROGRAM.publishedRecipe({ placedRecipeId, versionNumber });

      // assert
      expect(recipe?.ingredients.map((each) => each.grams)).toEqual([grams]);
    },
  );

  it.each([
    ["the draft's number", "item-porridge", 3],
    ["a number the program does not have", "item-porridge", 9],
    ["a version that does not hold it", "item-soup", 2],
    ["a recipe only the draft places", "item-salad", null],
    ["an alternative", "alternative-curry", null],
  ])("reads no recipe for %s", (_case, placedRecipeId, versionNumber) => {
    // act
    const recipe = PROGRAM.publishedRecipe({ placedRecipeId, versionNumber });

    // assert
    expect(recipe).toBeNull();
  });

  it("holds the library recipes its superseded and published versions place, not the draft's or an alternative's", () => {
    // act
    const ids = PROGRAM.publishedRecipeIds();

    // assert
    expect([...ids].sort()).toEqual(["porridge", "soup"]);
  });

  describe("alternatives she chose", () => {
    const NO_ALLERGENS: AllergenFacts = {
      clientAllergens: { status: "none" },
      foodAllergens: {},
    };
    const OATS_NOW_UNSAFE: AllergenFacts = {
      clientAllergens: {
        status: "recorded",
        known: ["gluten"],
        inOwnWords: [],
      },
      foodAllergens: { oats: ["gluten"] },
    };
    const curryOn = (...versionNumbers: number[]) =>
      versionNumbers.map((versionNumber) => ({
        versionNumber,
        alternativeId: "alternative-curry",
      }));
    const curryOf = (grams: number): PlacedAlternative => ({
      ...CURRY_ALTERNATIVE,
      ingredients: porridgeOf(grams).ingredients,
    });
    const CURRY_IN_EVERY_VERSION = programWith(
      [
        {
          ...version(1, "superseded"),
          publishedAt: NOW,
          content: contentPlacing(porridgeOf(40, [curryOf(41)])),
        },
        {
          ...version(2, "published"),
          publishedAt: LATER,
          content: contentPlacing(porridgeOf(60, [curryOf(61)])),
        },
        {
          ...version(3, "draft"),
          content: contentPlacing(porridgeOf(80, [curryOf(81)])),
        },
      ],
      NOW,
    );

    it.each([
      ["the version asked for", 1, curryOn(1), 41],
      ["the newest published version that holds it", null, curryOn(1, 2), 61],
    ])(
      "reads a chosen alternative with the grams of %s",
      (_case, versionNumber, swaps, grams) => {
        // act
        const recipe = CURRY_IN_EVERY_VERSION.chosenAlternative(
          { placedRecipeId: "alternative-curry", versionNumber },
          { swaps, facts: NO_ALLERGENS },
        );

        // assert
        expect(recipe?.ingredients.map((each) => each.grams)).toEqual([grams]);
      },
    );

    it.each([
      ["no swap chooses it", 2, [], NO_ALLERGENS],
      [
        "only a swap on another version chooses it",
        2,
        curryOn(1),
        NO_ALLERGENS,
      ],
      [
        "the newest version that holds it has no swap choosing it",
        null,
        curryOn(1),
        NO_ALLERGENS,
      ],
      ["it is no longer offered to her", 2, curryOn(2), OATS_NOW_UNSAFE],
      ["the version is a draft", 3, curryOn(3), NO_ALLERGENS],
    ])("reads no alternative when %s", (_case, versionNumber, swaps, facts) => {
      // act
      const recipe = CURRY_IN_EVERY_VERSION.chosenAlternative(
        { placedRecipeId: "alternative-curry", versionNumber },
        { swaps, facts },
      );

      // assert
      expect(recipe).toBeNull();
    });

    it.each([
      ["chosen on a superseded version", curryOn(1), NO_ALLERGENS, ["curry"]],
      ["chosen on no version", [], NO_ALLERGENS, []],
      ["chosen on a draft only", curryOn(3), NO_ALLERGENS, []],
      ["no longer offered to her", curryOn(1, 2), OATS_NOW_UNSAFE, []],
    ])(
      "holds the library recipes of an alternative %s",
      (_case, swaps, facts, expected) => {
        // act
        const ids = CURRY_IN_EVERY_VERSION.chosenAlternativeRecipeIds({
          swaps,
          facts,
        });

        // assert
        expect([...ids]).toEqual(expected);
      },
    );
  });
});

const V1_PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const STARTED_AT = new Date("2026-12-16T12:00:00.000Z");

function filledRow(exerciseId: string): ExerciseRow {
  return {
    id: `row-${exerciseId}`,
    exerciseId,
    slot: "A",
    startSets: [
      {
        id: "set-1",
        kind: "working",
        start: { reps: { min: 6, max: 8 }, rir: 2 },
      },
    ],
    restSeconds: 60,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
  };
}

function filledBlock(block: Block, exerciseId: string): Block {
  return {
    ...block,
    sessions: block.sessions.map((session) => ({
      ...session,
      rows: [filledRow(exerciseId)],
    })),
    cardioSessions: block.cardioSessions.map((cardio) => ({
      ...cardio,
      segments: cardio.segments.map((segment) =>
        segment.kind === "steady"
          ? { ...segment, exerciseId: "bike" }
          : segment,
      ),
    })),
  };
}

function beginnerPlan(exerciseId = "squat"): ProgramContent {
  const content = suggestedContent();

  return {
    ...content,
    plan: {
      blocks: content.plan.blocks.map((block) =>
        filledBlock(block, exerciseId),
      ),
    },
  };
}

function withBlocks(
  content: ProgramContent,
  change: (blocks: Block[]) => Block[],
): ProgramContent {
  return { ...content, plan: { blocks: change(content.plan.blocks) } };
}

function emptied(block: Block): Block {
  return {
    ...block,
    sessions: block.sessions.map((session) => ({ ...session, rows: [] })),
  };
}

function versionOnePublished(): ProgramVersionSnapshot {
  return {
    ...version(1, "published"),
    content: beginnerPlan(),
    publishedAt: V1_PUBLISHED_AT,
  };
}

function underWayWith(draftContent: ProgramContent): Program {
  return programWith(
    [
      versionOnePublished(),
      {
        ...version(2, "draft"),
        content: draftContent,
        createdAt: STARTED_AT,
        updatedAt: STARTED_AT,
      },
    ],
    V1_PUBLISHED_AT,
  );
}

function publishDayOn(year: number, month: number, day: number): PublishDay {
  return {
    today: CalendarDay.of(year, month, day),
    dayOne: CalendarDay.of(2026, 12, 4),
  };
}

describe("Program startNextVersion", () => {
  it("starts a draft numbered 2 that copies version 1 value for value and leaves version 1 as it is", () => {
    // arrange
    const program = programWith([versionOnePublished()], V1_PUBLISHED_AT);

    // act
    const start = program.startNextVersion(STARTED_AT);

    // assert
    if (start.status !== "started") throw new Error("expected a started draft");
    const [first, draft] = start.program.toSnapshot().versions;
    expect(first).toEqual(versionOnePublished());
    expect(draft).toEqual({
      number: 2,
      status: "draft",
      content: versionOnePublished().content,
      guideTexts: {},
      changeNote: "",
      createdAt: STARTED_AT,
      updatedAt: STARTED_AT,
      publishedAt: null,
    });
    expect(draft.content).not.toBe(first.content);
  });

  it("starts the next draft with the published version's daily targets", () => {
    // arrange
    const published: ProgramVersionSnapshot = {
      ...versionOnePublished(),
      content: {
        ...beginnerPlan(),
        nutrition: { dailyTargets: targetsAtTenBelow() },
      },
    };
    const program = programWith([published], V1_PUBLISHED_AT);

    // act
    const start = program.startNextVersion(STARTED_AT);

    // assert
    if (start.status !== "started") throw new Error("expected a started draft");
    const [first, draft] = start.program.toSnapshot().versions;
    expect(draft.content.nutrition).toEqual({
      dailyTargets: targetsAtTenBelow(),
    });
    expect(draft.content.nutrition).not.toBe(first.content.nutrition);
  });

  it("starts the next draft with its own copy of the published version's own formula", () => {
    // arrange
    const ownFormula: OwnFormulaCopy = {
      formulaId: "5f0c7a52-6a3e-4c55-9f0b-0f5f0c1f7a11",
      name: "Strength clients",
      weightMultiplier: 10,
      heightMultiplier: 6,
      ageMultiplier: -4,
      constant: 50,
    };
    const published: ProgramVersionSnapshot = {
      ...versionOnePublished(),
      content: {
        ...beginnerPlan(),
        nutrition: { dailyTargets: { ...targetsAtTenBelow(), ownFormula } },
      },
    };
    const program = programWith([published], V1_PUBLISHED_AT);

    // act
    const start = program.startNextVersion(STARTED_AT);

    // assert
    if (start.status !== "started") throw new Error("expected a started draft");
    const [first, draft] = start.program.toSnapshot().versions;
    const copied = draft.content.nutrition?.dailyTargets?.ownFormula;
    expect(copied).toEqual(ownFormula);
    expect(copied).not.toBe(first.content.nutrition?.dailyTargets?.ownFormula);
  });

  it("starts the next draft with the published version's meals, ids included", () => {
    // arrange
    const published: ProgramVersionSnapshot = {
      ...versionOnePublished(),
      content: { ...beginnerPlan(), nutrition: { mealPlan: threeMeals() } },
    };
    const program = programWith([published], V1_PUBLISHED_AT);

    // act
    const start = program.startNextVersion(STARTED_AT);

    // assert
    if (start.status !== "started") throw new Error("expected a started draft");
    const [first, draft] = start.program.toSnapshot().versions;
    expect(draft.content.nutrition).toEqual({ mealPlan: threeMeals() });
    expect(draft.content.nutrition?.mealPlan).not.toBe(
      first.content.nutrition?.mealPlan,
    );
  });

  it("starts the next draft with the published calorie changes and correction, without the frozen cycle", () => {
    // arrange
    const published: ProgramVersionSnapshot = {
      ...versionOnePublished(),
      content: {
        ...beginnerPlan(),
        nutrition: {
          cyclePhases: {
            ...CYCLE_PHASES,
            publishedCycle: {
              cycleMode: "adapted",
              lastPeriodStart: "2026-11-20",
              cycleLengthDays: 31,
            },
          },
        },
      },
    };
    const program = programWith([published], V1_PUBLISHED_AT);

    // act
    const start = program.startNextVersion(STARTED_AT);

    // assert
    if (start.status !== "started") throw new Error("expected a started draft");
    const [first, draft] = start.program.toSnapshot().versions;
    expect(draft.content.nutrition).toStrictEqual({
      cyclePhases: CYCLE_PHASES,
    });
    expect(first).toEqual(published);
  });

  it("numbers the draft after the program's latest version", () => {
    // arrange
    const program = programWith(
      [version(1, "superseded"), version(2, "published")],
      V1_PUBLISHED_AT,
    );

    // act
    const start = program.startNextVersion(STARTED_AT);

    // assert
    if (start.status !== "started") throw new Error("expected a started draft");
    expect(start.program.draft()?.versionNumber).toBe(3);
  });

  it.each<[string, ProgramVersionSnapshot[]]>([
    [
      "a draft beside the published version",
      [versionOnePublished(), version(2, "draft")],
    ],
    ["only a draft of version 1", [version(1, "draft")]],
  ])("answers draft-exists for %s", (_case, versions) => {
    // arrange
    const program = programWith(versions, V1_PUBLISHED_AT);

    // act
    const start = program.startNextVersion(STARTED_AT);

    // assert
    expect(start).toEqual({ status: "draft-exists" });
  });

  it("answers nothing-published when no version is published or a draft", () => {
    // arrange
    const program = programWith([version(1, "superseded")], V1_PUBLISHED_AT);

    // act
    const start = program.startNextVersion(STARTED_AT);

    // assert
    expect(start).toEqual({ status: "nothing-published" });
  });

  it("saves the new draft without touching version 1, and keeps level and language fixed", () => {
    // arrange
    const start = programWith(
      [versionOnePublished()],
      V1_PUBLISHED_AT,
    ).startNextVersion(STARTED_AT);
    if (start.status !== "started") throw new Error("expected a started draft");
    const changed = withBlocks(beginnerPlan("press"), ([first, ...others]) => [
      emptied(first),
      ...others,
    ]);

    // act
    const saving = start.program.saveDraft({
      content: changed,
      guideTexts: {},
      changeNote: "",
      level: "beginner",
      language: "en",
      at: LATER,
    });
    const levelChange = start.program.saveDraft({
      content: changed,
      guideTexts: {},
      changeNote: "",
      level: "advanced",
      language: "en",
      at: LATER,
    });

    // assert
    if (saving.status !== "saved") throw new Error("expected a saved draft");
    expect(saving.program.toSnapshot().versions[0]).toEqual(
      versionOnePublished(),
    );
    expect(saving.program.draft()?.content).toEqual(changed);
    expect(levelChange).toEqual({ status: "level-and-language-fixed" });
  });
});

describe("Program publish of a later version", () => {
  it("publishes version 2 unchanged on 16 December over version 1, which keeps its publish time, and keeps day 1", () => {
    // arrange
    const program = underWayWith(beginnerPlan());
    const at = new Date("2026-12-16T15:00:00.000Z");

    // act
    const publishing = program.publish(
      at,
      publishDayOn(2026, 12, 16),
      ADAPTED_CYCLE,
    );

    // assert
    if (publishing.status !== "published") {
      throw new Error("expected a published program");
    }
    const snapshot = publishing.program.toSnapshot();
    expect(snapshot.dayOne).toEqual(V1_PUBLISHED_AT);
    expect(snapshot.versions).toEqual([
      { ...versionOnePublished(), status: "superseded" },
      {
        ...version(2, "draft"),
        content: beginnerPlan(),
        status: "published",
        createdAt: STARTED_AT,
        updatedAt: at,
        publishedAt: at,
      },
    ]);
    expect(
      snapshot.versions.filter((stored) => stored.status === "published"),
    ).toHaveLength(1);
  });

  it("refuses on 4 January 2027 a draft without Hypertrophy, the block she is in", () => {
    // arrange
    const program = underWayWith(
      withBlocks(beginnerPlan(), ([foundation, , deload]) => [
        foundation,
        deload,
      ]),
    );
    const hypertrophy = beginnerPlan().plan.blocks[1];

    // act
    const publishing = program.publish(
      new Date("2027-01-04T12:00:00.000Z"),
      publishDayOn(2027, 1, 4),
      ADAPTED_CYCLE,
    );

    // assert
    expect(publishing).toEqual({
      status: "refused",
      refusals: [
        {
          code: "started-block-missing",
          originId: hypertrophy.originId,
          place: 2,
          type: "hypertrophy",
        },
      ],
    });
  });

  it("lists the place refusals before the content refusals", () => {
    // arrange
    const program = underWayWith(
      withBlocks(beginnerPlan(), ([foundation, , deload]) => [
        foundation,
        emptied(deload),
      ]),
    );

    // act
    const publishing = program.publish(
      new Date("2027-01-04T12:00:00.000Z"),
      publishDayOn(2027, 1, 4),
      ADAPTED_CYCLE,
    );

    // assert
    if (publishing.status !== "refused") throw new Error("expected refusals");
    expect(publishing.refusals.map((refusal) => refusal.code)).toEqual([
      "started-block-missing",
      "sessions-without-exercises",
    ]);
  });

  it("refuses on 18 December a draft whose Hypertrophy, starting within 14 days, is unfilled", () => {
    // arrange
    const program = underWayWith(
      withBlocks(beginnerPlan(), ([foundation, hypertrophy, deload]) => [
        foundation,
        emptied(hypertrophy),
        deload,
      ]),
    );

    // act
    const publishing = program.publish(
      new Date("2026-12-18T12:00:00.000Z"),
      publishDayOn(2026, 12, 18),
      ADAPTED_CYCLE,
    );

    // assert
    expect(publishing).toEqual({
      status: "refused",
      refusals: [
        {
          code: "sessions-without-exercises",
          blockId: beginnerPlan().plan.blocks[1].id,
        },
      ],
    });
  });

  it("still holds the exercises of the version it supersedes", () => {
    // arrange
    const program = underWayWith(beginnerPlan("press"));

    // act
    const publishing = program.publish(
      new Date("2026-12-16T15:00:00.000Z"),
      publishDayOn(2026, 12, 16),
      ADAPTED_CYCLE,
    );

    // assert
    if (publishing.status !== "published") {
      throw new Error("expected a published program");
    }
    const ids = publishing.program.publishedExerciseIds();
    expect([ids.has("squat"), ids.has("press")]).toEqual([true, true]);
  });
});

describe("Program publishedPlan filled", () => {
  it("marks a block filled when every scheduled session and cardio day is, apart from whether it is written", () => {
    // arrange
    const content = withBlocks(
      beginnerPlan(),
      ([foundation, hypertrophy, deload]) => [
        {
          ...foundation,
          sessions: foundation.sessions.map((session, index) =>
            index === 0 ? session : { ...session, rows: [] },
          ),
        },
        emptied(hypertrophy),
        deload,
      ],
    );
    const program = programWith(
      [{ ...versionOnePublished(), content }],
      V1_PUBLISHED_AT,
    );

    // act
    const blocks = program.publishedPlan()?.blocks;

    // assert
    expect(blocks?.map(({ written, filled }) => ({ written, filled }))).toEqual(
      [
        { written: true, filled: false },
        { written: false, filled: false },
        { written: true, filled: true },
      ],
    );
  });
});

describe("Program versionListing", () => {
  it("lists every version in ascending order with its state, publish time and change note, without content", () => {
    // arrange
    const firstPublishedAt = new Date("2026-12-04T12:00:00.000Z");
    const secondPublishedAt = new Date("2026-12-16T12:00:00.000Z");
    const program = programWith(
      [
        { ...version(3, "draft"), changeNote: "Deload moved a week earlier." },
        { ...version(1, "superseded"), publishedAt: firstPublishedAt },
        {
          ...version(2, "published"),
          publishedAt: secondPublishedAt,
          changeNote: "Squats moved to Friday.",
        },
      ],
      firstPublishedAt,
    );

    // act
    const listing = program.versionListing();

    // assert
    expect(listing).toEqual([
      {
        number: 1,
        status: "superseded",
        publishedAt: firstPublishedAt,
        changeNote: "",
      },
      {
        number: 2,
        status: "published",
        publishedAt: secondPublishedAt,
        changeNote: "Squats moved to Friday.",
      },
      {
        number: 3,
        status: "draft",
        publishedAt: null,
        changeNote: "Deload moved a week earlier.",
      },
    ]);
  });
});

describe("Program nutritionByVersion", () => {
  const FIRST_PUBLISHED = new Date("2026-12-04T12:00:00.000Z");
  const publishedAt = { publishedAt: FIRST_PUBLISHED };

  it("reads the nutrition of the superseded and the published versions that have any, in ascending order", () => {
    // arrange
    const program = programWith(
      [
        {
          ...version(3, "published"),
          ...publishedAt,
          content: withFilledLunch(EMPTY_CONTENT),
        },
        {
          ...version(1, "superseded"),
          ...publishedAt,
          content: { ...EMPTY_CONTENT, nutritionNotes: "Eat slowly." },
        },
        { ...version(2, "superseded"), ...publishedAt },
      ],
      FIRST_PUBLISHED,
    );

    // act
    const readings = program.nutritionByVersion();

    // assert
    expect(readings.map((reading) => reading.versionNumber)).toEqual([1, 3]);
    expect(readings[0].nutrition.notes).toBe("Eat slowly.");
    expect(readings[1].nutrition.mealWeek.mon).toEqual([
      {
        id: "lunch",
        name: "Lunch",
        time: "12:30",
        calories: 160,
        items: [
          {
            kind: "food",
            name: "Banana",
            icon: "fruit",
            grams: 120,
            calories: 120,
          },
          {
            id: "item-porridge",
            kind: "recipe",
            name: "Porridge",
            icon: "pot",
            minutes: 15,
            calories: 40,
            alternatives: [],
          },
        ],
      },
    ]);
  });

  it("never reads a draft's nutrition", () => {
    // arrange
    const program = programWith(
      [
        {
          ...version(1, "published"),
          ...publishedAt,
          content: { ...EMPTY_CONTENT, nutritionNotes: "Eat slowly." },
        },
        {
          ...version(2, "draft"),
          content: {
            ...withFilledLunch(EMPTY_CONTENT),
            nutritionNotes: "Not yet hers to read.",
          },
        },
      ],
      FIRST_PUBLISHED,
    );

    // act
    const readings = program.nutritionByVersion();

    // assert
    expect(readings.map((reading) => reading.versionNumber)).toEqual([1]);
    expect(JSON.stringify(readings)).not.toContain("Not yet hers to read.");
    expect(JSON.stringify(readings)).not.toContain("Banana");
  });

  it("reads nothing for a program that only has a draft, or whose versions have no nutrition", () => {
    // arrange
    const onlyDraft = programWith([
      { ...version(1, "draft"), content: withFilledLunch(EMPTY_CONTENT) },
    ]);
    const withoutNutrition = programWith(
      [{ ...version(1, "published"), ...publishedAt }],
      FIRST_PUBLISHED,
    );

    // act
    const readings = [
      onlyDraft.nutritionByVersion(),
      withoutNutrition.nutritionByVersion(),
    ];

    // assert
    expect(readings).toEqual([[], []]);
  });
});

describe("Program alternatives", () => {
  function recipeOf(id: string, foodId: string): PlacedAlternative {
    return {
      id,
      kind: "recipe",
      recipeId: `recipe-${id}`,
      name: id,
      icon: null,
      prepMinutes: 5,
      cookMinutes: 10,
      instructions: "",
      ingredients: [
        {
          foodId,
          name: foodId,
          grams: 100,
          method: "raw",
          per100g: { kcal: 100, protein: 5, carb: 15, fat: 2 },
        },
      ],
    };
  }

  function contentOffering(
    ...alternatives: PlacedAlternative[]
  ): ProgramContent {
    return {
      ...EMPTY_CONTENT,
      nutrition: {
        mealPlan: {
          meals: [{ id: "lunch", name: "Lunch", time: "12:30" }],
          filledMeals: [
            {
              day: "mon",
              mealId: "lunch",
              items: [{ ...recipeOf("porridge", "oats"), alternatives }],
            },
          ],
        },
      },
    };
  }

  function alternativeIdsByVersion(
    readings: ReturnType<Program["nutritionByVersion"]>,
  ) {
    return readings.map(({ versionNumber, nutrition }) => [
      versionNumber,
      nutrition.mealWeek.mon
        .flatMap((meal) => meal.items)
        .flatMap((item) => (item.kind === "recipe" ? item.alternatives : []))
        .map((alternative) => alternative.id),
    ]);
  }

  const PROGRAM = programWith(
    [
      {
        ...version(1, "superseded"),
        publishedAt: NOW,
        content: contentOffering(
          recipeOf("old-rice", "rice"),
          recipeOf("old-tahini", "tahini"),
        ),
      },
      {
        ...version(2, "published"),
        publishedAt: NOW,
        content: contentOffering(
          recipeOf("new-tahini", "tahini"),
          recipeOf("new-rice", "rice"),
        ),
      },
      {
        ...version(3, "draft"),
        content: contentOffering(recipeOf("drafted-beans", "beans")),
      },
    ],
    NOW,
  );

  it("lists those offered to the client in the superseded and the published versions, never a draft's", () => {
    // act
    const readings = PROGRAM.nutritionByVersion({
      clientAllergens: {
        status: "recorded",
        known: ["sesame"],
        inOwnWords: [],
      },
      foodAllergens: { rice: [], tahini: ["sesame"], beans: [] },
    });

    // assert
    expect(alternativeIdsByVersion(readings)).toEqual([
      [1, ["old-rice"]],
      [2, ["new-rice"]],
    ]);
  });

  it("lists none without the allergen facts", () => {
    // act
    const readings = PROGRAM.nutritionByVersion();

    // assert
    expect(alternativeIdsByVersion(readings)).toEqual([
      [1, []],
      [2, []],
    ]);
  });

  it("names the foods of the superseded and the published versions' alternatives, each once", () => {
    // act
    const foodIds = PROGRAM.alternativeFoodIds();

    // assert
    expect([...foodIds].sort()).toEqual(["rice", "tahini"]);
  });

  describe("offersAlternative", () => {
    const SESAME_ALLERGY: AllergenFacts = {
      clientAllergens: {
        status: "recorded",
        known: ["sesame"],
        inOwnWords: [],
      },
      foodAllergens: { rice: [], tahini: ["sesame"], beans: [] },
    };
    const OFFERED_CHOICE = {
      versionNumber: 2,
      weekday: "mon",
      placedRecipeId: "porridge",
      alternativeId: "new-rice",
    } as const;

    it("offers an alternative that is safe for her in place of the recipe placed on the weekday", () => {
      // act
      const offered = PROGRAM.offersAlternative(OFFERED_CHOICE, SESAME_ALLERGY);

      // assert
      expect(offered).toBe(true);
    });

    it.each([
      ["an alternative unsafe for her", { alternativeId: "new-tahini" }],
      ["a weekday the recipe is not placed on", { weekday: "tue" }],
      ["an alternative of another version", { alternativeId: "old-rice" }],
      ["a recipe the version does not place", { placedRecipeId: "new-rice" }],
      ["the recipe itself as its alternative", { alternativeId: "porridge" }],
      ["a draft", { versionNumber: 3, alternativeId: "drafted-beans" }],
      ["a version the program does not have", { versionNumber: 9 }],
    ] as const)("does not offer %s", (_case, asked) => {
      // act
      const offered = PROGRAM.offersAlternative(
        { ...OFFERED_CHOICE, ...asked },
        SESAME_ALLERGY,
      );

      // assert
      expect(offered).toBe(false);
    });

    it("does not offer an alternative of a recipe in a phase extra", () => {
      // arrange
      const content = contentOffering();
      const mealPlan = content.nutrition?.mealPlan;
      const withExtra = programWith(
        [
          {
            ...version(1, "published"),
            publishedAt: NOW,
            content: {
              ...content,
              nutrition: mealPlan && {
                mealPlan: {
                  ...mealPlan,
                  phaseExtras: [
                    {
                      id: "extra",
                      phase: "luteal",
                      name: "Extra snack",
                      time: "21:00",
                      items: [
                        {
                          ...recipeOf("extra-oats", "oats"),
                          alternatives: [recipeOf("extra-rice", "rice")],
                        },
                      ],
                    },
                  ],
                },
              },
            },
          },
        ],
        NOW,
      );

      // act
      const offered = withExtra.offersAlternative(
        {
          versionNumber: 1,
          weekday: "mon",
          placedRecipeId: "extra-oats",
          alternativeId: "extra-rice",
        },
        SESAME_ALLERGY,
      );

      // assert
      expect(offered).toBe(false);
    });
  });
});

describe("Program versionReading", () => {
  const VERSION_ONE_PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
  const VERSION_TWO_PUBLISHED_AT = new Date("2026-12-16T12:00:00.000Z");
  const versionOneContent: ProgramContent = {
    ...suggestedContent(),
    header: { title: "Version one", focus: "", personalNote: "" },
  };
  const versionTwoContent: ProgramContent = {
    ...suggestedContent(),
    header: { title: "Version two", focus: "", personalNote: "" },
  };
  const program = programWith(
    [
      {
        ...version(1, "superseded"),
        content: versionOneContent,
        publishedAt: VERSION_ONE_PUBLISHED_AT,
      },
      {
        ...version(2, "published"),
        content: versionTwoContent,
        publishedAt: VERSION_TWO_PUBLISHED_AT,
      },
      version(3, "draft"),
    ],
    VERSION_ONE_PUBLISHED_AT,
  );

  it("reads a superseded version by its number, with its own content and publication time", () => {
    // arrange
    const versionNumber = 1;

    // act
    const reading = program.versionReading(versionNumber);

    // assert
    expect(reading?.plan.versionNumber).toBe(1);
    expect(reading?.plan.publishedAt).toEqual(VERSION_ONE_PUBLISHED_AT);
    expect(reading?.content).toEqual(versionOneContent);
  });

  it("reads the published version by its number as publishedReading does", () => {
    // arrange
    const versionNumber = 2;

    // act
    const reading = program.versionReading(versionNumber);

    // assert
    expect(reading).toEqual(program.publishedReading());
    expect(reading?.content).toEqual(versionTwoContent);
  });

  it.each([3, 4, 0, -1, 1.5, Number.NaN])(
    "reads nothing for %s, the draft's number included",
    (versionNumber) => {
      // act
      const reading = program.versionReading(versionNumber);

      // assert
      expect(reading).toBeNull();
    },
  );

  it("reads nothing for a program without day 1", () => {
    // arrange
    const withoutDayOne = programWith([
      { ...version(1, "published"), publishedAt: VERSION_ONE_PUBLISHED_AT },
    ]);

    // act
    const reading = withoutDayOne.versionReading(1);

    // assert
    expect(reading).toBeNull();
  });
});

describe("Program published cues and swaps", () => {
  const SQUAT_ID = "squat";
  const LUNGE_ID = "lunge";
  const LEG_PRESS_ID = "leg-press";
  const GOBLET_ID = "goblet-squat";
  const DEADLIFT_ID = "deadlift";
  const ROW_ID = "seated-row";

  function cuedRow(
    exerciseId: string,
    cues: string,
    substitutions: string[] = [],
  ): ExerciseRow {
    return { ...usedRowOf(exerciseId, substitutions), cues };
  }

  function programOf(versions: ReturnType<typeof snapshotOf>[]): Program {
    return Program.reconstitute({
      id: "program-1",
      clientId: "client-1",
      goal: "Build muscle",
      level: "beginner",
      language: "en",
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
      dayOne: versions.some(({ status }) => status !== "draft")
        ? FIRST_PUBLISHED_AT
        : null,
      versions,
    });
  }

  const program = programOf([
    snapshotOf(
      1,
      "superseded",
      contentOf("Version one", [
        cuedRow(LUNGE_ID, "Superseded cue.", [GOBLET_ID]),
        usedRowOf(DEADLIFT_ID),
      ]),
    ),
    snapshotOf(
      2,
      "published",
      contentOf("Version two", [
        cuedRow(SQUAT_ID, " Brace first. ", [
          LEG_PRESS_ID,
          SQUAT_ID,
          GOBLET_ID,
        ]),
        cuedRow(SQUAT_ID, "Slow down.", [GOBLET_ID, LEG_PRESS_ID]),
        cuedRow(SQUAT_ID, "Brace first."),
        cuedRow(SQUAT_ID, ""),
        usedRowOf(LUNGE_ID),
        usedRowOf(ROW_ID),
      ]),
    ),
    snapshotOf(
      3,
      "draft",
      contentOf("Draft", [cuedRow(ROW_ID, "Draft cue.", [GOBLET_ID])]),
    ),
  ]);

  it("gives the cues the coach wrote for an exercise in the published version's rows, each once and trimmed", () => {
    // arrange
    const libraryCues = "Library cue.";

    // act
    const cues = program.publishedCuesOf(SQUAT_ID, libraryCues);

    // assert
    expect(cues).toEqual(["Brace first.", "Slow down."]);
  });

  it("gives the library's cues when no row of the published version has any", () => {
    // arrange
    const libraryCues = " Step long. ";

    // act
    const cues = program.publishedCuesOf(LUNGE_ID, libraryCues);

    // assert
    expect(cues).toEqual(["Step long."]);
  });

  it("gives no cues when neither the rows nor the library has any", () => {
    // arrange
    const libraryCues = "  ";

    // act
    const cues = program.publishedCuesOf(LUNGE_ID, libraryCues);

    // assert
    expect(cues).toEqual([]);
  });

  it.each([
    ["only the draft's rows", ROW_ID],
    ["only a superseded version's rows", LUNGE_ID],
  ])("leaves cues written in %s out", (_case, exerciseId) => {
    // arrange
    const libraryCues = "Library cue.";

    // act
    const cues = program.publishedCuesOf(exerciseId, libraryCues);

    // assert
    expect(cues).toEqual(["Library cue."]);
  });

  it("lists an exercise's swaps in stored order, each once, without the exercise itself", () => {
    // act
    const swapIds = program.publishedSwapIdsOf(SQUAT_ID);

    // assert
    expect(swapIds).toEqual([LEG_PRESS_ID, GOBLET_ID]);
  });

  it.each([
    ["the published version does not use", DEADLIFT_ID],
    ["only the draft gives swaps to", ROW_ID],
    ["only a superseded version gives swaps to", LUNGE_ID],
  ])("lists no swaps for an exercise %s", (_case, exerciseId) => {
    // act
    const swapIds = program.publishedSwapIdsOf(exerciseId);

    // assert
    expect(swapIds).toEqual([]);
  });

  it("gives the library's cues and no swaps while nothing is published", () => {
    // arrange
    const draftOnly = programOf([
      snapshotOf(
        1,
        "draft",
        contentOf("Draft", [cuedRow(SQUAT_ID, "Draft cue.", [GOBLET_ID])]),
      ),
    ]);

    // act
    const cues = draftOnly.publishedCuesOf(SQUAT_ID, "Library cue.");
    const swapIds = draftOnly.publishedSwapIdsOf(SQUAT_ID);

    // assert
    expect(cues).toEqual(["Library cue."]);
    expect(swapIds).toEqual([]);
  });
});

describe("Program guide texts and change note", () => {
  const publishedTwo: ProgramVersionSnapshot = {
    ...version(2, "published"),
    content: beginnerPlan(),
    guideTexts: { warmUp: "Version two's", noWeight: "" },
    changeNote: "Why",
    publishedAt: LATER,
  };

  function versionTwoDraftProgram(): Program {
    const supersededOne: ProgramVersionSnapshot = {
      ...version(1, "superseded"),
      content: beginnerPlan("press"),
      guideTexts: standardGuideTexts("en"),
      publishedAt: NOW,
    };
    const start = programWith(
      [supersededOne, publishedTwo],
      NOW,
    ).startNextVersion(STARTED_AT);
    if (start.status !== "started") throw new Error("expected a started draft");

    return start.program;
  }

  it("starts a program's draft with the eight standard guide texts in its language and no change note", () => {
    // arrange
    const result = ProgramSetup.from(
      {
        goal: "Lose fat",
        level: "beginner",
        trainingDays: 3,
        sessionMinutes: 45,
        language: "en",
        dailySteps: 6000,
        splitShape: "full-body",
        equipment: ["Dumbbells"],
      },
      CLIENT_COACHING,
    );
    if (result.status === "invalid") throw new Error("expected a valid setup");

    // act
    const program = Program.started({
      id: "program-1",
      clientId: "client-1",
      setup: result.setup,
      content: EMPTY_CONTENT,
      at: NOW,
    });

    // assert
    expect(program.draft()).toMatchObject({
      guideTexts: standardGuideTexts("en"),
      changeNote: "",
    });
  });

  it("stores the guide texts as sent and drops the change note of a version 1 draft", () => {
    // arrange
    const program = programWith([version(1, "draft")]);

    // act
    const saving = program.saveDraft({
      content: EMPTY_CONTENT,
      guideTexts: { warmUp: "Mine" },
      changeNote: "Why",
      level: "beginner",
      language: "en",
      at: LATER,
    });

    // assert
    if (saving.status !== "saved") throw new Error("expected a saved draft");
    expect(saving.program.draft()).toMatchObject({
      guideTexts: { warmUp: "Mine" },
      changeNote: "",
    });
  });

  it("stores the change note of a version 2 draft", () => {
    // arrange
    const program = versionTwoDraftProgram();

    // act
    const saving = program.saveDraft({
      content: EMPTY_CONTENT,
      guideTexts: { warmUp: "Mine" },
      changeNote: "Why",
      level: "beginner",
      language: "en",
      at: LATER,
    });

    // assert
    if (saving.status !== "saved") throw new Error("expected a saved draft");
    expect(saving.program.draft()).toMatchObject({
      guideTexts: { warmUp: "Mine" },
      changeNote: "Why",
    });
  });

  it("starts a version from the published one's content and guide texts, as a copy, without its change note", () => {
    // arrange
    const program = versionTwoDraftProgram();

    // act
    const draft = program.draft();

    // assert
    expect(draft).toMatchObject({
      versionNumber: 3,
      content: publishedTwo.content,
      guideTexts: publishedTwo.guideTexts,
      changeNote: "",
    });
    expect(draft?.guideTexts).not.toBe(publishedTwo.guideTexts);
  });

  it("starts a draft with no guide texts from a published version that has none", () => {
    // arrange
    const published: ProgramVersionSnapshot = {
      ...versionOnePublished(),
      guideTexts: {},
    };

    // act
    const start = programWith([published], V1_PUBLISHED_AT).startNextVersion(
      STARTED_AT,
    );

    // assert
    if (start.status !== "started") throw new Error("expected a started draft");
    expect(start.program.draft()?.guideTexts).toEqual({});
  });

  it("leaves an earlier version's reading as it was when the draft is saved", () => {
    // arrange
    const program = versionTwoDraftProgram();
    const before = program.versionReading(1);

    // act
    const saving = program.saveDraft({
      content: EMPTY_CONTENT,
      guideTexts: { warmUp: "Mine" },
      changeNote: "Why",
      level: "beginner",
      language: "en",
      at: LATER,
    });

    // assert
    if (saving.status !== "saved") throw new Error("expected a saved draft");
    expect(saving.program.versionReading(1)).toEqual(before);
  });
});

describe("Program whatChanged", () => {
  const PUBLISHED_AT = new Date("2026-12-16T12:00:00.000Z");

  function publishedVersion(
    number: number,
    status: VersionStatus,
    changeNote: string,
  ): ProgramVersionSnapshot {
    return {
      ...version(number, status),
      publishedAt: PUBLISHED_AT,
      changeNote,
    };
  }

  it("is the published version's change note from version 2", () => {
    // arrange
    const program = programWith(
      [
        publishedVersion(1, "superseded", ""),
        publishedVersion(2, "published", "Squats moved to Friday."),
      ],
      PUBLISHED_AT,
    );

    // act
    const whatChanged = program.whatChanged();

    // assert
    expect(whatChanged).toEqual({
      versionNumber: 2,
      changeNote: "Squats moved to Friday.",
    });
  });

  it("is nothing for version 1", () => {
    // arrange
    const program = programWith(
      [publishedVersion(1, "published", "Written anyway.")],
      PUBLISHED_AT,
    );

    // act
    const whatChanged = program.whatChanged();

    // assert
    expect(whatChanged).toBeNull();
  });

  it.each([
    ["empty", ""],
    ["only white space", " \n\t "],
  ])("is nothing when the note is %s", (_case, changeNote) => {
    // arrange
    const program = programWith(
      [
        publishedVersion(1, "superseded", ""),
        publishedVersion(2, "published", changeNote),
      ],
      PUBLISHED_AT,
    );

    // act
    const whatChanged = program.whatChanged();

    // assert
    expect(whatChanged).toBeNull();
  });

  it("is nothing when a later published version has no note", () => {
    // arrange
    const program = programWith(
      [
        publishedVersion(1, "superseded", ""),
        publishedVersion(2, "superseded", "Squats moved to Friday."),
        publishedVersion(3, "published", ""),
      ],
      PUBLISHED_AT,
    );

    // act
    const whatChanged = program.whatChanged();

    // assert
    expect(whatChanged).toBeNull();
  });

  it("never reads a draft's note", () => {
    // arrange
    const program = programWith(
      [
        publishedVersion(1, "superseded", ""),
        publishedVersion(2, "published", "Squats moved to Friday."),
        {
          ...version(3, "draft"),
          changeNote: "Deload moved a week earlier.",
        },
      ],
      PUBLISHED_AT,
    );

    // act
    const whatChanged = program.whatChanged();

    // assert
    expect(whatChanged).toEqual({
      versionNumber: 2,
      changeNote: "Squats moved to Friday.",
    });
  });
});
