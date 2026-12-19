// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  Block,
  CardioSession,
  ClientLevel,
  ExerciseRow,
  GuideTexts,
  LibraryExercise,
  Session,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  examplePublishedPage,
  type PublishedProgramPage,
} from "~test-support/published-program-page";

import { CoachProgram } from "./coach-program";
import { spokenText, viewerIsIn } from "~test-support/program-reader";
import { SAMPLE_GUIDE_TEXTS } from "~test-support/sample-program-texts";
import { stubMatchMedia } from "~test-support/viewport";

const MONDAY_OF_WEEK_1 = "/?week=1&day=mon";
const SQUAT_SWAPS = /^2 swaps\s*for Back squat$/;
const WEDNESDAY_OF_WEEK_1 = "/?week=1&day=wed";

function libraryExercise(
  id: string,
  name: string,
  facts: Partial<LibraryExercise> = {},
): LibraryExercise {
  return {
    id,
    name,
    type: "resistance",
    unit: "reps",
    perSide: false,
    pattern: "isolation",
    role: null,
    primaryMuscles: ["Quadriceps"],
    secondaryMuscles: [],
    equipment: ["Barbell"],
    tags: [],
    cues: `${name} cues`,
    videoPath: null,
    archived: false,
    ...facts,
  };
}

const HIP_SWITCH = libraryExercise("hip-switch", "90/90 Hip Switches", {
  type: "mobility",
  perSide: true,
  equipment: [],
});
const SQUAT = libraryExercise("squat", "Back squat", {
  videoPath: "/videos/squat.mp4",
});
const GOBLET = libraryExercise("goblet", "Goblet squat", {
  equipment: ["Dumbbells"],
});
const HACK = libraryExercise("hack", "Hack squat", { archived: true });
const LUNGE = libraryExercise("lunge", "Split squat", { perSide: true });
const BENCH = libraryExercise("bench", "Bench press");
const ROW = libraryExercise("row", "Seated row", { equipment: ["Cable"] });
const PLANK = libraryExercise("plank", "Plank", {
  unit: "time",
  equipment: [],
});
const STRETCH = libraryExercise("stretch", "Hamstring stretch", {
  type: "stretching",
  unit: "time",
  perSide: true,
  equipment: [],
});
const WALK = libraryExercise("walk", "Treadmill walk", {
  type: "cardio",
  unit: "time",
  equipment: ["Treadmill"],
});
const BIKE = libraryExercise("bike", "Stationary bike", {
  type: "cardio",
  unit: "time",
  equipment: ["Bike"],
});

type PlannedSet = ExerciseRow["startSets"][number];

const LIBRARY = [
  HIP_SWITCH,
  SQUAT,
  GOBLET,
  HACK,
  LUNGE,
  BENCH,
  ROW,
  PLANK,
  STRETCH,
  WALK,
  BIKE,
];

function working(
  id: string,
  reps: [number, number],
  rir: number,
  weightKg?: number,
): PlannedSet {
  return {
    id,
    kind: "working",
    start: {
      reps: { min: reps[0], max: reps[1] },
      rir,
      ...(weightKg === undefined ? {} : { weightKg }),
    },
  };
}

function warmUp(id: string, reps: number): PlannedSet {
  return {
    id,
    kind: "warm-up",
    start: { reps: { min: reps, max: reps }, rir: 5 },
  };
}

function row(
  id: string,
  exerciseId: string,
  details: Partial<ExerciseRow>,
): ExerciseRow {
  return {
    id,
    exerciseId,
    slot: "A",
    startSets: [working(`${id}-1`, [8, 10], 2)],
    restSeconds: 90,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
    ...details,
  };
}

const FULL_BODY_ROWS: ExerciseRow[] = [
  row("squat-row", SQUAT.id, {
    slot: "A",
    startSets: [
      warmUp("squat-w", 8),
      working("squat-1", [8, 10], 2, 60),
      working("squat-2", [8, 10], 2, 60),
    ],
    restSeconds: 120,
    tempo: "3-1-1",
    lastSetTechnique: "drop-set",
    substitutions: [GOBLET.id, HACK.id],
  }),
  row("lunge-row", LUNGE.id, {
    slot: "B",
    startSets: [working("lunge-1", [10, 12], 3)],
    progression: { kind: "custom", text: "Add two reps each week." },
  }),
  row("bench-row", BENCH.id, {
    slot: "C",
    supersetGroup: "pair",
    startSets: [working("bench-1", [8, 12], 3)],
  }),
  row("row-row", ROW.id, {
    slot: "C",
    supersetGroup: "pair",
    restSeconds: 75,
    startSets: [working("row-1", [8, 12], 3)],
  }),
  row("plank-row", PLANK.id, {
    slot: "D",
    startSets: [working("plank-1", [30, 45], 3)],
  }),
];

function fullBody(changes: Partial<Session> = {}): Session {
  return {
    id: "block-1-a",
    originId: "block-1-a",
    name: "Full Body A",
    warmUp: {
      items: [
        {
          id: "hip",
          exerciseId: HIP_SWITCH.id,
          sets: 1,
          reps: { min: 10, max: 10 },
        },
      ],
    },
    coolDown: {
      enabled: true,
      items: [{ id: "hamstring", exerciseId: STRETCH.id, seconds: 30 }],
    },
    rows: FULL_BODY_ROWS,
    ...changes,
  };
}

function cardio(segments: CardioSession["segments"]): CardioSession {
  return {
    id: "block-1-walk",
    originId: "block-1-walk",
    name: "Easy walk",
    segments,
  };
}

const TWO_SEGMENTS: CardioSession["segments"] = [
  {
    id: "walk-segment",
    kind: "steady",
    exerciseId: WALK.id,
    minutes: 10,
    intensity: "easy",
  },
  {
    id: "bike-segment",
    kind: "steady",
    exerciseId: BIKE.id,
    minutes: 20,
    intensity: "hard",
  },
];

function intervals(
  changes: Partial<
    Extract<CardioSession["segments"][number], { kind: "rounds" }>
  > = {},
): CardioSession["segments"][number] {
  return {
    id: "intervals-segment",
    kind: "rounds",
    items: [
      { id: "walk-item", exerciseId: WALK.id, workSeconds: 30 },
      { id: "bike-item", exerciseId: BIKE.id, reps: 12 },
    ],
    easySeconds: 90,
    restBetweenRoundsSeconds: 0,
    rounds: 4,
    intensity: "hard",
    ...changes,
  };
}

const INTERVALS_DAY: CardioSession["segments"] = [
  {
    id: "warm",
    kind: "steady",
    exerciseId: WALK.id,
    minutes: 5,
    intensity: "easy",
  },
  intervals({
    items: [{ id: "i", exerciseId: BIKE.id, workSeconds: 30 }],
    rounds: 8,
  }),
  {
    id: "cool",
    kind: "steady",
    exerciseId: WALK.id,
    minutes: 5,
    intensity: "easy",
  },
];

type DayChanges = {
  archived?: readonly LibraryExercise[];
  session?: Partial<Session>;
  segments?: CardioSession["segments"];
  level?: ClientLevel;
  hypertrophyRows?: ExerciseRow[];
  hypertrophy?: Partial<Block>;
  guideTexts?: GuideTexts;
};

/** The example plan with a full Monday session and a two-segment Wednesday cardio day in Foundation. */
function programWithDays(changes: DayChanges = {}): PublishedProgramPage {
  const page = examplePublishedPage({
    hypertrophy: changes.hypertrophy,
    foundation: {},
  });
  const [foundation, hypertrophy, deload] = page.reading.content.plan.blocks;
  const withFoundation: Block = {
    ...foundation,
    sessions: [
      fullBody(changes.session),
      ...foundation.sessions.filter(({ id }) => id !== "block-1-a"),
    ],
    cardioSessions: [cardio(changes.segments ?? TWO_SEGMENTS)],
  };
  const withHypertrophy: Block = changes.hypertrophyRows
    ? {
        ...hypertrophy,
        sessions: hypertrophy.sessions.map((session) =>
          session.id === "block-2-a"
            ? { ...session, rows: changes.hypertrophyRows ?? [] }
            : session,
        ),
      }
    : hypertrophy;

  return {
    ...page,
    reading: {
      ...page.reading,
      guideTexts: changes.guideTexts ?? SAMPLE_GUIDE_TEXTS,
      level: changes.level ?? page.reading.level,
      libraryExercises: LIBRARY.map((exercise) =>
        changes.archived?.includes(exercise)
          ? { ...exercise, archived: true }
          : exercise,
      ),
      content: {
        ...page.reading.content,
        plan: { blocks: [withFoundation, withHypertrophy, deload] },
      },
    },
  };
}

beforeEach(() => {
  viewerIsIn("Europe/Bucharest");
  stubMatchMedia(() => false);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("an opened session day", () => {
  it("lists the warm-up with amounts, the exercises in order with their positions and the cool-down with seconds and its note", async () => {
    // arrange, act
    await renderPage(programWithDays(), MONDAY_OF_WEEK_1);

    // assert
    const warmUpBand = region("Warm-up");
    expect(
      within(warmUpBand).getByRole("button", { name: "90/90 Hip Switches" }),
    ).toBeVisible();
    expect(warmUpBand).toHaveTextContent("1 × 10 per side");
    expect(exercisePositions()).toEqual([
      ["A", "Back squat"],
      ["B", "Split squat"],
      ["C1", "Bench press"],
      ["C2", "Seated row"],
      ["D", "Plank"],
    ]);
    const coolDownBand = region("Cool-down");
    expect(
      within(coolDownBand).getByRole("button", { name: "Hamstring stretch" }),
    ).toBeVisible();
    expect(coolDownBand).toHaveTextContent("30 s per side");
    expect(coolDownBand).toHaveTextContent(/Easy walking and a few stretches/);
  });

  it("leaves out a cool-down that is off", async () => {
    // arrange, act
    await renderPage(
      programWithDays({
        session: {
          coolDown: {
            enabled: false,
            items: [{ id: "hamstring", exerciseId: STRETCH.id, seconds: 30 }],
          },
        },
      }),
      MONDAY_OF_WEEK_1,
    );

    // assert
    expect(
      within(openedDay()).queryByRole("region", { name: "Cool-down" }),
    ).toBeNull();
  });

  it("shows a superset as one unit that says how to alternate and where the rest falls", async () => {
    // arrange, act
    await renderPage(programWithDays(), MONDAY_OF_WEEK_1);

    // assert
    const superset = within(openedDay()).getByRole("list", {
      name: "Superset",
    });
    expect(
      within(superset).getAllByRole("heading", { level: 4 }).map(spokenText),
    ).toEqual(["Bench press", "Seated row"]);
    expect(openedDay()).toHaveTextContent(
      "Alternate C1 and C2. Rest 1:15 after C2.",
    );
  });

  it("tables the sets: warm-up sets marked without RIR, working sets numbered from 1 with reps, RIR and the suggested weight", async () => {
    // arrange, act
    await renderPage(programWithDays(), MONDAY_OF_WEEK_1);

    // assert
    const table = screen.getByRole("table", { name: "Sets for Back squat" });
    expect(table).toHaveAccessibleName("Sets for Back squat");
    expect(columnHeads(table)).toEqual(["Set", "Reps", "RIR", "Weight"]);
    expect(setRows(table)).toEqual([
      ["Warm-up set 1", "8, warm-up", "none", "lighter"],
      ["Set 1", "8–10", "2", "60 kg"],
      ["Set 2", "8–10", "2", "60 kg"],
    ]);
  });

  it("leaves the weight column out when no set has a weight", async () => {
    // arrange, act
    await renderPage(programWithDays(), MONDAY_OF_WEEK_1);

    // assert
    expect(
      columnHeads(screen.getByRole("table", { name: "Sets for Split squat" })),
    ).toEqual(["Set", "Reps", "RIR"]);
  });

  it("reads seconds for a timed exercise and says per side after each value of a per-side one", async () => {
    // arrange, act
    await renderPage(programWithDays(), MONDAY_OF_WEEK_1);

    // assert
    expect(
      setRows(screen.getByRole("table", { name: "Sets for Plank" }))[0][1],
    ).toBe("30–45s");
    expect(
      setRows(
        screen.getByRole("table", { name: "Sets for Split squat" }),
      )[0][1],
    ).toBe("10–12per side");
  });

  it("shows rest, tempo and the last-set technique, the swaps behind their disclosure and the custom rule's words", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(programWithDays(), MONDAY_OF_WEEK_1);
    const squat = exercise("Back squat");
    expect(within(squat).queryByRole("list", { name: /Swaps/ })).toBeNull();

    // act
    await user.click(within(squat).getByRole("button", { name: SQUAT_SWAPS }));

    // assert
    expect(targets(squat)).toEqual([
      ["Rest", "2:00"],
      ["Tempo", "3-1-1"],
      ["Last set", "Drop set"],
    ]);
    const swaps = within(squat).getByRole("list", {
      name: "Swaps for Back squat",
    });
    expect(
      within(swaps)
        .getAllByRole("button")
        .map((swap) => swap.textContent),
    ).toEqual(["Goblet squatDumbbells", "Hack squatarchivedBarbell"]);
    expect(squat).toHaveTextContent("Same sets, reps and RIR as Back squat.");
    expect(exercise("Split squat")).toHaveTextContent(
      "How to progress. Add two reps each week.",
    );
  });

  it("opens a swap's own detail from the substitutions", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(programWithDays(), MONDAY_OF_WEEK_1);
    const squat = exercise("Back squat");
    await user.click(within(squat).getByRole("button", { name: SQUAT_SWAPS }));

    // act
    await user.click(
      within(squat).getByRole("button", { name: /Goblet squat/ }),
    );

    // assert
    const detail = await screen.findByRole("dialog", { name: "Goblet squat" });
    expect(detail).toHaveTextContent("Swap for A · Back squat");
  });

  it("opens How to warm up on request", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(programWithDays(), MONDAY_OF_WEEK_1);

    // act
    await user.click(screen.getByRole("button", { name: "How to warm up" }));

    // assert
    expect(
      screen.getByRole("button", { name: "How to warm up" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("region", { name: "How to warm up" }),
    ).toHaveTextContent(/\S/);
  });

  it("reads a missing exercise as Exercise removed, not a button, and still shows its sets and the rest of the session", async () => {
    // arrange
    const gone = row("gone-row", "gone", {
      slot: "D",
      startSets: [working("gone-1", [12, 15], 2)],
    });

    // act
    await renderPage(
      programWithDays({ session: { rows: [...FULL_BODY_ROWS, gone] } }),
      MONDAY_OF_WEEK_1,
    );

    // assert
    const removed = exercise("Exercise removed");
    expect(within(removed).queryByRole("button")).toBeNull();
    expect(
      setRows(
        within(removed).getByRole("table", {
          name: "Sets for Exercise removed",
        }),
      )[0][1],
    ).toBe("12–15");
    expect(exercise("Back squat")).toBeVisible();
  });
});

describe("an archived exercise", () => {
  it("keeps its name as a button with archived beside it, and its sets, rest, tempo, technique and rule's words as before", async () => {
    // arrange
    await renderPage(programWithDays(), MONDAY_OF_WEEK_1);
    const before = readingOf(["Back squat", "Split squat"]);
    cleanup();

    // act
    await renderPage(
      programWithDays({ archived: [SQUAT, LUNGE] }),
      MONDAY_OF_WEEK_1,
    );

    // assert
    const squat = exercise("Back squat");
    const name = within(squat).getByRole("button", {
      name: "Back squat",
      description: "archived, cues and video",
    });
    expect(name.parentElement).toHaveTextContent("Back squatarchived");
    expect(readingOf(["Back squat", "Split squat"])).toEqual(before);
  });

  it("opens its detail at the week's targets with its cues, muscles, equipment, swaps and how to progress, reading archived, with no library link, and returns focus on Escape", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(programWithDays({ archived: [SQUAT] }), MONDAY_OF_WEEK_1);
    const opener = within(openedDay()).getByRole("button", {
      name: "Back squat",
    });

    // act
    await user.click(opener);

    // assert
    const detail = await screen.findByRole("dialog", { name: "Back squat" });
    expect(
      within(detail).getByRole("heading", { level: 2, name: "Back squat" }),
    ).toHaveAccessibleDescription("archived");
    expect(detail).toHaveTextContent("Working2 sets × 8–10");
    expect(detail).toHaveTextContent("Back squat cues");
    expect(within(detail).getByText("Primary").nextSibling).toHaveTextContent(
      "Quadriceps",
    );
    expect(within(detail).getByText("Equipment").nextSibling).toHaveTextContent(
      "Barbell",
    );
    expect(
      within(within(detail).getByRole("list", { name: "Swaps for Back squat" }))
        .getAllByRole("button")
        .map((swap) => swap.textContent),
    ).toEqual(["Goblet squatDumbbells", "Hack squatarchivedBarbell"]);
    expect(progressionOf(detail)).toMatch(/^Each week has its own targets/);
    expect(within(detail).queryByRole("link")).toBeNull();
    expect(
      within(detail).queryByRole("button", { name: /Restore/ }),
    ).toBeNull();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });

  it("counts an archived swap, lists it with archived and opens its own detail without the library link, and goes back to the row's exercise", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(programWithDays(), MONDAY_OF_WEEK_1);
    const squat = exercise("Back squat");
    await user.click(within(squat).getByRole("button", { name: SQUAT_SWAPS }));

    // act
    await user.click(
      within(
        within(squat).getByRole("list", { name: "Swaps for Back squat" }),
      ).getByRole("button", { name: /^Hack squat\s?archived/ }),
    );

    // assert
    const detail = await screen.findByRole("dialog", { name: "Hack squat" });
    expect(detail).toHaveTextContent("Swap for A · Back squat");
    expect(
      within(detail).getByRole("heading", { level: 2, name: "Hack squat" }),
    ).toHaveAccessibleDescription("archived");
    expect(within(detail).queryByRole("link")).toBeNull();
    await user.click(
      within(detail).getByRole("button", { name: "Back to Back squat" }),
    );
    expect(
      screen.getByRole("dialog", { name: "Back squat" }),
    ).toBeInTheDocument();
  });

  it("offers Edit in exercise library on a swap that is not archived when the row's own exercise is", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(programWithDays({ archived: [SQUAT] }), MONDAY_OF_WEEK_1);
    const squat = exercise("Back squat");
    await user.click(within(squat).getByRole("button", { name: SQUAT_SWAPS }));

    // act
    await user.click(
      within(squat).getByRole("button", { name: /^Goblet squat/ }),
    );

    // assert
    const detail = await screen.findByRole("dialog", { name: "Goblet squat" });
    expect(
      within(detail).getByRole("link", { name: "Edit in exercise library" }),
    ).toHaveAttribute("href", `/coach/training/exercises/${GOBLET.id}`);
  });

  it.each([
    ["a warm-up", HIP_SWITCH, MONDAY_OF_WEEK_1],
    ["a cool-down", STRETCH, MONDAY_OF_WEEK_1],
    ["a cardio segment", BIKE, WEDNESDAY_OF_WEEK_1],
  ])(
    "opens its detail from %s, reading archived",
    async (_case, archived, address) => {
      // arrange
      const user = userEvent.setup();
      await renderPage(programWithDays({ archived: [archived] }), address);

      // act
      await user.click(
        within(openedDay()).getByRole("button", {
          name: archived.name,
          description: /^archived/,
        }),
      );

      // assert
      const detail = await screen.findByRole("dialog", {
        name: archived.name,
      });
      expect(
        within(detail).getByRole("heading", {
          level: 2,
          name: archived.name,
        }),
      ).toHaveAccessibleDescription("archived");
      expect(within(detail).queryByRole("link")).toBeNull();
    },
  );

  it("reads without archived and offers the library link again once restored, with the same sets and swaps", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(programWithDays({ archived: [SQUAT] }), MONDAY_OF_WEEK_1);
    const archivedReading = readingOf(["Back squat"]);
    cleanup();

    // act
    await renderPage(programWithDays(), MONDAY_OF_WEEK_1);
    const restoredText = openedDay().textContent;
    const restoredReading = readingOf(["Back squat"]);
    await user.click(
      within(openedDay()).getByRole("button", { name: "Back squat" }),
    );

    // assert
    expect(restoredText).not.toContain("archived");
    expect(restoredReading).toEqual(archivedReading);
    const detail = await screen.findByRole("dialog", { name: "Back squat" });
    expect(
      within(detail).getByRole("heading", { level: 2, name: "Back squat" }),
    ).not.toHaveAccessibleDescription();
    expect(
      within(detail).getByRole("link", { name: "Edit in exercise library" }),
    ).toBeInTheDocument();
  });
});

describe("the sets of a week", () => {
  it("shows the stored sets in the first week of a block", async () => {
    // arrange, act
    await renderPage(
      programWithDays({ level: "intermediate" }),
      MONDAY_OF_WEEK_1,
    );

    // assert
    expect(workingSets("Back squat")).toEqual([
      ["8–10", "2", "60 kg"],
      ["8–10", "2", "60 kg"],
    ]);
  });

  it("raises reps within the range, keeps the weight from falling and lowers RIR to no less than 1 in a later Hypertrophy week for an intermediate client", async () => {
    // arrange
    const hypertrophyRows = [
      row("press", BENCH.id, {
        startSets: [
          working("press-1", [8, 12], 3, 60),
          working("press-2", [8, 12], 3, 60),
        ],
      }),
    ];

    // act
    await renderPage(
      programWithDays({ level: "intermediate", hypertrophyRows }),
      "/?week=10&day=mon",
    );

    // assert
    expect(workingSets("Bench press")).toEqual([
      ["12", "1", "60 kg"],
      ["12", "1", "60 kg"],
    ]);
  });

  it("keeps RIR the same every week for a beginner", async () => {
    // arrange
    const hypertrophyRows = [
      row("press", BENCH.id, {
        startSets: [working("press-1", [8, 12], 3, 60)],
      }),
    ];

    // act
    await renderPage(
      programWithDays({ level: "beginner", hypertrophyRows }),
      "/?week=10&day=mon",
    );

    // assert
    expect(workingSets("Bench press").map(([, rir]) => rir)).toEqual(["3"]);
  });

  it("keeps RIR the same every week in a Foundation block", async () => {
    // arrange, act
    await renderPage(
      programWithDays({ level: "intermediate" }),
      "/?week=4&day=mon",
    );

    // assert
    expect(workingSets("Back squat").map(([, rir]) => rir)).toEqual(["2", "2"]);
  });

  it("keeps the first week's sets every week for a row on a custom rule", async () => {
    // arrange, act
    await renderPage(
      programWithDays({ level: "intermediate" }),
      "/?week=4&day=mon",
    );

    // assert
    expect(workingSets("Split squat")).toEqual([["10–12per side", "3"]]);
  });

  it("shows week 3 with the weight the coach typed for it and the weeks beside it without it", async () => {
    // arrange
    const user = userEvent.setup();
    const squat = row("squat-row", SQUAT.id, {
      startSets: [
        warmUp("squat-w", 8),
        working("squat-1", [8, 10], 2),
        working("squat-2", [8, 10], 2),
      ],
      weekChanges: { 3: { typed: { "squat-1": { weightKg: 60 } } } },
    });
    await renderPage(
      programWithDays({ session: { rows: [squat] } }),
      "/?week=3&day=mon",
    );
    const week3 = squatSets();

    // act
    await user.click(screen.getByRole("button", { name: "Next week" }));
    await user.click(screen.getByRole("tab", { name: /^Monday 28 December/ }));
    const week4 = squatSets();
    await user.click(screen.getByRole("button", { name: "Previous week" }));
    await user.click(screen.getByRole("button", { name: "Previous week" }));
    await user.click(screen.getByRole("tab", { name: /^Monday 14 December/ }));
    const week2 = squatSets();

    // assert
    expect(
      [week2, week3, week4].map((sets) => sets.map(([mark]) => mark)),
    ).toEqual(
      Array.from({ length: 3 }, () => ["Warm-up set 1", "Set 1", "Set 2"]),
    );
    expect(week3.filter((cells) => cells.includes("60 kg"))).toEqual([
      expect.arrayContaining(["Set 1", "60 kg"]),
    ]);
    expect(week2.flat()).not.toContain("60 kg");
    expect(week4.flat()).not.toContain("60 kg");
  });

  it("shows no weight and the calibration text once at the top of a calibration week's session, and not in another week", async () => {
    // arrange
    const user = userEvent.setup();
    const hypertrophyRows = [
      row("press", BENCH.id, {
        startSets: [working("press-1", [8, 12], 3, 60)],
      }),
    ];
    await renderPage(
      programWithDays({
        level: "intermediate",
        hypertrophyRows,
        hypertrophy: { calibrationWeek: true },
      }),
      "/?week=5&day=mon",
    );
    const calibrationShown =
      within(openedDay()).queryAllByText(/finding your weights/).length;
    const columns = columnHeads(
      screen.getByRole("table", { name: "Sets for Bench press" }),
    );

    // act
    await user.click(screen.getByRole("button", { name: "Next week" }));

    // assert
    expect(calibrationShown).toBe(1);
    expect(columns).toEqual(["Set", "Reps", "RIR"]);
    expect(within(openedDay()).queryByText(/finding your weights/)).toBeNull();
  });
});

describe("an opened session day's own texts", () => {
  it("reads the version's own calibration text and progression guide in place of the standard", async () => {
    // arrange
    const hypertrophyRows = [
      row("press", BENCH.id, {
        startSets: [working("press-1", [8, 12], 3, 60)],
      }),
    ];

    // act
    await renderPage(
      programWithDays({
        hypertrophyRows,
        hypertrophy: { calibrationWeek: true },
        guideTexts: {
          ...SAMPLE_GUIDE_TEXTS,
          calibration: "**Week one.** Start light and write it all down.",
        },
      }),
      "/?week=5&day=mon",
    );

    // assert
    expect(openedDay()).toHaveTextContent(
      "Week one. Start light and write it all down.",
    );
    expect(within(openedDay()).queryByText(/finding your weights/)).toBeNull();
  });

  it("reads an edited calibration text as its paragraphs and its list", async () => {
    // arrange
    const hypertrophyRows = [
      row("press", BENCH.id, {
        startSets: [working("press-1", [8, 12], 3, 60)],
      }),
    ];

    // act
    await renderPage(
      programWithDays({
        hypertrophyRows,
        hypertrophy: { calibrationWeek: true },
        guideTexts: {
          calibration:
            "**Week one.** Start light.\nWrite it *all* down.\n— Weight\n— Reps",
        },
      }),
      "/?week=5&day=mon",
    );

    // assert
    const paragraphs = within(openedDay())
      .getAllByRole("paragraph")
      .map((paragraph) => paragraph.textContent);
    expect(paragraphs).toContain("Week one. Start light.");
    expect(paragraphs).toContain("Write it all down.");
    expect(within(openedDay()).getByText("all")).toHaveRole("emphasis");
    expect(
      within(openedDay())
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(expect.arrayContaining(["Weight", "Reps"]));
  });

  it("reads an edited progression guide in an exercise's detail with its lead-ins, its emphasis and its list", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(
      programWithDays({
        guideTexts: {
          progression:
            "**How to progress:** Follow the week's targets.\n**Add weight** when you reach the top of the range.\nGo *slowly*.\n— One rep\n— Then weight",
        },
      }),
      MONDAY_OF_WEEK_1,
    );

    // act
    await user.click(
      within(openedDay()).getByRole("button", { name: "Back squat" }),
    );

    // assert
    const detail = await screen.findByRole("dialog", { name: "Back squat" });
    const section = progressionSection(detail);
    expect(
      within(section)
        .getAllByRole("paragraph")
        .map((paragraph) => paragraph.textContent),
    ).toEqual([
      "Follow the week's targets.",
      "Add weight when you reach the top of the range.",
      "Go slowly.",
    ]);
    expect(within(section).getByText("slowly")).toHaveRole("emphasis");
    expect(
      within(section)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["One rep", "Then weight"]);
    expect(section).not.toHaveTextContent("*");
  });

  it("shows no calibration note in a calibration week when she cleared the text", async () => {
    // arrange, act
    await renderPage(
      programWithDays({
        hypertrophy: { calibrationWeek: true },
        guideTexts: { ...SAMPLE_GUIDE_TEXTS, calibration: "" },
      }),
      "/?week=5&day=mon",
    );

    // assert
    expect(within(openedDay()).queryByText(/finding your weights/)).toBeNull();
  });
});

describe("an opened cardio day", () => {
  it("numbers several segments and reads each exercise, its minutes and its intensity", async () => {
    // arrange, act
    await renderPage(programWithDays(), WEDNESDAY_OF_WEEK_1);

    // assert
    const walk = screen.getByRole("table", {
      name: "Segment 1, Treadmill walk",
    });
    const bike = screen.getByRole("table", {
      name: "Segment 2, Stationary bike",
    });
    expect(setRows(walk)).toEqual([["Steady", "10 min", "Easy"]]);
    expect(setRows(bike)).toEqual([["Steady", "20 min", "Hard"]]);
    expect(
      screen.getByRole("button", { name: "Treadmill walk" }),
    ).toHaveAccessibleDescription("cues, segment 1");
    expect(
      screen.getByRole("button", { name: "Stationary bike" }),
    ).toHaveAccessibleDescription("cues, segment 2");
    expect(segmentNumbers()).toEqual([
      ["1", "Treadmill walk"],
      ["2", "Stationary bike"],
    ]);
  });

  it("does not number one segment, and its name names no segment", async () => {
    // arrange, act
    await renderPage(
      programWithDays({ segments: TWO_SEGMENTS.slice(0, 1) }),
      WEDNESDAY_OF_WEEK_1,
    );

    // assert
    expect(
      screen.getByRole("button", { name: "Treadmill walk" }),
    ).toHaveAccessibleDescription("cues");
    expect(segmentNumbers()).toEqual([["", "Treadmill walk"]]);
  });

  it("opens Effort levels with only the day's intensities", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(programWithDays(), WEDNESDAY_OF_WEEK_1);

    // act
    await user.click(screen.getByRole("button", { name: "Effort levels" }));

    // assert
    const panel = screen.getByRole("region", { name: "Effort levels" });
    expect(
      within(panel)
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).toEqual(["Easy", "Hard"]);
    expect(panel).toHaveTextContent("You can hold a conversation.");
    expect(panel).toHaveTextContent("Only a few words at a time.");
  });

  it("opens a cardio day without a segment with its name and no length", async () => {
    // arrange, act
    await renderPage(programWithDays({ segments: [] }), WEDNESDAY_OF_WEEK_1);

    // assert
    const day = openedDay();
    expect(within(day).getByRole("heading", { level: 3 })).toHaveTextContent(
      "Easy walk",
    );
    expect(day).not.toHaveTextContent(/min/);
    expect(within(day).queryByRole("table")).toBeNull();
    expect(screen.queryByRole("button", { name: "Effort levels" })).toBeNull();
  });
});

describe("an opened cardio day with an intervals segment", () => {
  it("reads the heading, the rounds with their length, each exercise with its work and the easy time after it", async () => {
    // arrange, act
    await renderPage(
      programWithDays({ segments: [intervals()] }),
      WEDNESDAY_OF_WEEK_1,
    );

    // assert
    const table = screen.getByRole("table", { name: "Segment 1, Intervals" });
    expect(
      within(openedDay()).getByRole("heading", { level: 4 }),
    ).toHaveTextContent("Intervals");
    expect(setRows(table)).toEqual([
      ["4 rounds · 16 min, intensity Hard"],
      ["Treadmill walk", "30 s"],
      ["then", "1:30 easy"],
      ["Stationary bike", "12 reps"],
      ["then", "1:30 easy"],
    ]);
    expect(
      within(table).getByRole("button", { name: "Treadmill walk" }),
    ).toBeInTheDocument();
  });

  it("shows no easy row at zero easy time and a rest row only above zero", async () => {
    // arrange
    const noEasy = intervals({ easySeconds: 0 });
    const withRest = intervals({
      easySeconds: 0,
      restBetweenRoundsSeconds: 45,
    });

    // act
    await renderPage(
      programWithDays({ segments: [noEasy] }),
      WEDNESDAY_OF_WEEK_1,
    );

    // assert
    const table = screen.getByRole("table", { name: "Segment 1, Intervals" });
    expect(table).not.toHaveTextContent("easy");
    expect(table).not.toHaveTextContent("Rest between rounds");
    cleanup();
    await renderPage(
      programWithDays({ segments: [withRest] }),
      WEDNESDAY_OF_WEEK_1,
    );
    expect(
      screen.getByRole("table", { name: "Segment 1, Intervals" }),
    ).toHaveTextContent("Rest between rounds45 s");
  });

  it("reads a rounds segment with no exercise as No exercises yet", async () => {
    // arrange, act
    await renderPage(
      programWithDays({ segments: [intervals({ items: [] })] }),
      WEDNESDAY_OF_WEEK_1,
    );

    // assert
    expect(
      screen.getByRole("table", { name: "Segment 1, Intervals" }),
    ).toHaveTextContent("No exercises yet");
  });

  it("numbers the segments of a day and keeps the effort column for its steady ones", async () => {
    // arrange, act
    await renderPage(
      programWithDays({ segments: INTERVALS_DAY }),
      WEDNESDAY_OF_WEEK_1,
    );

    // assert
    expect(
      within(openedDay())
        .getAllByRole("heading", { level: 4 })
        .map((heading) => heading.textContent),
    ).toEqual([
      "Treadmill walkcues, segment 1",
      "Intervals",
      "Treadmill walkcues, segment 3",
    ]);
    expect(
      setRows(screen.getByRole("table", { name: "Segment 1, Treadmill walk" })),
    ).toEqual([["Steady", "5 min", "Easy"]]);
    expect(
      within(
        screen.getByRole("table", { name: "Segment 2, Intervals" }),
      ).queryByRole("columnheader", { name: "Effort" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", {
        name: "Treadmill walk",
        description: "cues, segment 1",
      }),
    ).toBeInTheDocument();
  });

  it("reads the day's length and lists Easy and Hard under Effort levels", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(
      programWithDays({ segments: INTERVALS_DAY }),
      WEDNESDAY_OF_WEEK_1,
    );

    // act
    await user.click(screen.getByRole("button", { name: "Effort levels" }));

    // assert
    expect(
      within(screen.getByRole("region", { name: "Effort levels" }))
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).toEqual(["Easy", "Hard"]);
    expect(
      within(openedDay()).getByText("26 min", { selector: "p" }),
    ).toBeVisible();
  });

  it.each([
    ["no easy time", intervals({ easySeconds: 0 })],
    ["no exercise", intervals({ items: [] })],
  ])("lists no Easy when the intervals have %s", async (_case, segment) => {
    // arrange
    const user = userEvent.setup();
    await renderPage(
      programWithDays({ segments: [segment] }),
      WEDNESDAY_OF_WEEK_1,
    );

    // act
    await user.click(screen.getByRole("button", { name: "Effort levels" }));

    // assert
    expect(
      within(screen.getByRole("region", { name: "Effort levels" }))
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).toEqual(["Hard"]);
  });

  it("opens an interval exercise's detail with its work, rounds and intensity and gives focus back to its name", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(
      programWithDays({ segments: [intervals()] }),
      WEDNESDAY_OF_WEEK_1,
    );
    const opener = within(openedDay()).getByRole("button", {
      name: "Stationary bike",
    });

    // act
    await user.click(opener);
    const detail = await screen.findByRole("dialog", {
      name: "Stationary bike",
    });
    const text = detail.textContent;
    await user.keyboard("{Escape}");

    // assert
    expect(text).toContain("Work12 reps");
    expect(text).toContain("Rounds4");
    expect(text).toContain("IntensityHard");
    expect(opener).toHaveFocus();
  });

  it("opens an archived interval exercise's detail, reading archived, with its work, rounds and intensity and no library link", async () => {
    // arrange
    const user = userEvent.setup();
    const archived = libraryExercise("old-bike", "Old bike", {
      archived: true,
      type: "cardio",
    });
    const page = programWithDays({
      segments: [
        intervals({
          items: [{ id: "o", exerciseId: archived.id, workSeconds: 30 }],
        }),
      ],
    });
    page.reading.libraryExercises = [...LIBRARY, archived];

    await renderPage(page, WEDNESDAY_OF_WEEK_1);
    const table = screen.getByRole("table", { name: "Segment 1, Intervals" });

    // act
    await user.click(
      within(table).getByRole("button", {
        name: "Old bike",
        description: /^archived/,
      }),
    );

    // assert
    const detail = await screen.findByRole("dialog", { name: "Old bike" });
    expect(table).toHaveTextContent("archived");
    expect(
      within(detail).getByRole("heading", { level: 2, name: "Old bike" }),
    ).toHaveAccessibleDescription("archived");
    expect(
      within(detail)
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).toEqual(expect.arrayContaining(["Work", "Rounds", "Intensity"]));
    expect(within(detail).queryByRole("link")).toBeNull();
  });
});

describe("the exercise detail", () => {
  it.each([
    [
      "a session exercise",
      "Back squat",
      MONDAY_OF_WEEK_1,
      "Working2 sets × 8–10",
    ],
    [
      "a warm-up exercise",
      "90/90 Hip Switches",
      MONDAY_OF_WEEK_1,
      "Warm-up1 set × 10 per side",
    ],
    [
      "a cool-down stretch",
      "Hamstring stretch",
      MONDAY_OF_WEEK_1,
      "Hold30 s per side",
    ],
    [
      "a cardio segment",
      "Stationary bike",
      WEDNESDAY_OF_WEEK_1,
      "Duration20 min",
    ],
  ])(
    "opens from %s with the week's targets and keeps focus inside, closing on Escape back to the name",
    async (_case, name, address, target) => {
      // arrange
      const user = userEvent.setup();
      await renderPage(programWithDays(), address);
      const opener = within(openedDay()).getByRole("button", { name });

      // act
      await user.click(opener);
      const detail = await screen.findByRole("dialog", { name });
      const targetsText = detail.textContent;
      await user.tab();
      const focusInside = detail.contains(document.activeElement);
      await user.keyboard("{Escape}");

      // assert
      expect(targetsText).toContain(target);
      expect(focusInside).toBe(true);
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(opener).toHaveFocus();
    },
  );

  it("offers Edit in exercise library, leading to that exercise's editor", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(programWithDays(), MONDAY_OF_WEEK_1);

    // act
    await user.click(
      within(openedDay()).getByRole("button", { name: "Back squat" }),
    );

    // assert
    const detail = await screen.findByRole("dialog", { name: "Back squat" });
    expect(
      within(detail).getByRole("link", { name: "Edit in exercise library" }),
    ).toHaveAttribute("href", `/coach/training/exercises/${SQUAT.id}`);
  });

  it("reads the program's how to progress for a row on the default rule and the row's own words for a custom rule", async () => {
    // arrange
    const user = userEvent.setup();
    await renderPage(programWithDays(), MONDAY_OF_WEEK_1);

    // act
    await user.click(
      within(openedDay()).getByRole("button", { name: "Back squat" }),
    );
    const byDefault = progressionOf(
      await screen.findByRole("dialog", { name: "Back squat" }),
    );
    await user.keyboard("{Escape}");
    await user.click(
      within(openedDay()).getByRole("button", { name: "Split squat" }),
    );
    const custom = progressionOf(
      await screen.findByRole("dialog", { name: "Split squat" }),
    );

    // assert
    expect(byDefault).toMatch(
      /^Each week has its own targets: follow the reps/,
    );
    expect(byDefault).not.toContain("*");
    expect(custom).toBe("Add two reps each week.");
  });
});

function openedDay(): HTMLElement {
  return within(screen.getByRole("tabpanel")).getAllByRole("region")[0];
}

function region(name: string): HTMLElement {
  return within(openedDay()).getByRole("region", { name });
}

function exercise(name: string): HTMLElement {
  const heading = within(openedDay()).getByRole("heading", {
    level: 4,
    name: new RegExp(`^${name}`),
  });

  return heading.closest("article") as HTMLElement;
}

function positionsAndNames(): string[][] {
  return within(openedDay())
    .getAllByRole("heading", { level: 4 })
    .filter((heading) => heading.closest("article"))
    .map((heading) => [
      heading.previousElementSibling?.textContent ?? "",
      spokenText(heading),
    ]);
}

function exercisePositions(): string[][] {
  return positionsAndNames();
}

function segmentNumbers(): string[][] {
  return positionsAndNames();
}

function targets(element: HTMLElement): string[][] {
  return within(element)
    .getAllByRole("term")
    .map((term) => [
      term.textContent ?? "",
      term.nextElementSibling?.textContent ?? "",
    ]);
}

function columnHeads(table: HTMLElement): string[] {
  return within(table)
    .getAllByRole("columnheader")
    .map((head) => head.textContent ?? "");
}

function setRows(table: HTMLElement): string[][] {
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((tableRow) => Array.from(tableRow.children).map(spokenText));
}

function squatSets(): string[][] {
  return setRows(screen.getByRole("table", { name: "Sets for Back squat" }));
}

function workingSets(name: string): string[][] {
  return setRows(screen.getByRole("table", { name: `Sets for ${name}` }))
    .filter(([mark]) => !mark.includes("Warm-up"))
    .map(([, ...values]) => values);
}

/** What an exercise reads beside its name: its targets, how it progresses and its sets. */
function readingOf(names: readonly string[]) {
  return names.map((name) => {
    const article = exercise(name);

    return {
      targets: targets(article),
      swaps: within(article).queryByRole("button", { name: /swaps? for/ })
        ?.textContent,
      rule: article.querySelector("p")?.textContent ?? null,
      sets: setRows(
        within(article).getByRole("table", { name: `Sets for ${name}` }),
      ),
    };
  });
}

function progressionSection(detail: HTMLElement): HTMLElement {
  const heading = within(detail).getByRole("heading", {
    name: "How to progress",
  });

  return heading.nextElementSibling as HTMLElement;
}

function progressionOf(detail: HTMLElement): string {
  return progressionSection(detail).textContent ?? "";
}

async function renderPage(view: PublishedProgramPage, address: string) {
  const router = createMemoryRouter(
    [{ Component: () => <CoachProgram view={view} />, path: "/" }],
    { initialEntries: [address] },
  );

  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 1, name: "Program" });
}
