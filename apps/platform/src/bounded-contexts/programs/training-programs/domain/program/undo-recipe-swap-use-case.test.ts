import { describe, expect, it } from "vitest";

import { withSwappableLunches } from "~test-support/placed-nutrition";
import {
  CREATED_AT,
  FIRST_PUBLISHED_AT,
  contentOf,
  snapshotOf,
} from "~test-support/version-documents";
import { zonedDaysPort } from "~test-support/zoned-days";

import { Program } from "./program";
import type { ProgramVersionSnapshot } from "./program-version";
import type { RecipeSwapKey } from "./recipe-swaps-port";
import { SwapDayReading } from "./swap-day";
import { UndoRecipeSwapUseCase } from "./undo-recipe-swap-use-case";

const AUTH_SUBJECT_ID = "auth-subject-1";
const CLIENT_ID = "client-1";
const MONDAY_MORNING = new Date("2026-12-14T08:00:00.000Z");
const MONDAY_NOON = new Date("2026-12-14T12:00:00.000Z");
const TODAY = "2026-12-14";
const SWAPPABLE = withSwappableLunches(contentOf("", []));

function programWith(versions: ProgramVersionSnapshot[]): Program {
  return Program.reconstitute({
    id: "program-1",
    clientId: CLIENT_ID,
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

const PUBLISHED = programWith([snapshotOf(1, "published", SWAPPABLE)]);

type Arrangement = {
  clientId?: string | null;
  program?: Program | null;
  timeZone?: string | null;
  now?: Date;
  swapIsThere?: boolean;
};

function undoRecipeSwap({
  clientId = CLIENT_ID,
  program = PUBLISHED,
  timeZone = "UTC",
  now = MONDAY_MORNING,
  swapIsThere = true,
}: Arrangement = {}) {
  const removed: RecipeSwapKey[] = [];
  const incidents: unknown[] = [];
  const undoRecipeSwapUseCase = new UndoRecipeSwapUseCase({
    ownClientPort: { clientIdOf: async () => clientId },
    programStorePort: { findByClientId: async () => program },
    swapDayReading: new SwapDayReading({
      clientTimeZonePort: { timeZoneOf: async () => timeZone },
      zonedDaysPort,
      clockPort: { now: () => now },
    }),
    recipeSwapsPort: {
      remove: async (key) => {
        removed.push(key);

        return swapIsThere;
      },
    },
    programIncidentsPort: {
      recipeSwapUndone: (incident) => {
        incidents.push(incident);
      },
    },
  });

  return {
    removed,
    incidents,
    undo: (day = TODAY) =>
      undoRecipeSwapUseCase.execute({
        authSubjectId: AUTH_SUBJECT_ID,
        versionNumber: 1,
        day,
        placedRecipeId: "pilaf",
      }),
  };
}

describe("UndoRecipeSwapUseCase", () => {
  it.each([TODAY, "2026-12-21"])(
    "removes her swap of the recipe on %s from her own program",
    async (day) => {
      // arrange
      const { undo, removed } = undoRecipeSwap();

      // act
      const answer = await undo(day);

      // assert
      expect(answer).toBe("undone");
      expect(removed).toEqual([
        {
          programId: "program-1",
          versionNumber: 1,
          day,
          placedRecipeId: "pilaf",
        },
      ]);
    },
  );

  it("reports the undone swap by its ids only", async () => {
    // arrange
    const { undo, incidents } = undoRecipeSwap();

    // act
    await undo();

    // assert
    expect(incidents).toEqual([
      {
        clientId: CLIENT_ID,
        versionNumber: 1,
        day: TODAY,
        placedRecipeId: "pilaf",
      },
    ]);
  });

  it("answers that it is undone and reports nothing when there was no swap to remove", async () => {
    // arrange
    const { undo, incidents } = undoRecipeSwap({ swapIsThere: false });

    // act
    const answer = await undo();

    // assert
    expect(answer).toBe("undone");
    expect(incidents).toEqual([]);
  });

  it.each<[string, Arrangement]>([
    ["no client", { clientId: null }],
    ["no program", { program: null }],
    [
      "only a draft",
      { program: programWith([snapshotOf(1, "draft", SWAPPABLE)]) },
    ],
  ])(
    "answers that the plan changed for an account with %s and removes nothing",
    async (_case, arrangement) => {
      // arrange
      const { undo, removed, incidents } = undoRecipeSwap(arrangement);

      // act
      const answer = await undo();

      // assert
      expect(answer).toBe("plan-changed");
      expect(removed).toEqual([]);
      expect(incidents).toEqual([]);
    },
  );

  it.each(["2026-12-13", "2026-02-30"])(
    "answers that the day has passed for %j and removes nothing",
    async (day) => {
      // arrange
      const { undo, removed, incidents } = undoRecipeSwap();

      // act
      const answer = await undo(day);

      // assert
      expect(answer).toBe("day-passed");
      expect(removed).toEqual([]);
      expect(incidents).toEqual([]);
    },
  );

  it("answers that the day has passed once it has in her time zone, though not yet in UTC", async () => {
    // arrange
    const { undo, removed } = undoRecipeSwap({
      timeZone: "Pacific/Auckland",
      now: MONDAY_NOON,
    });

    // act
    const answer = await undo(TODAY);

    // assert
    expect(answer).toBe("day-passed");
    expect(removed).toEqual([]);
  });
});
