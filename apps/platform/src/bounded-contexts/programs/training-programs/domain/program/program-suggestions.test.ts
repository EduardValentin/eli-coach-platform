import { describe, expect, it } from "vitest";

import type { LibraryExercise } from "./library-exercise";
import type { Block, ExerciseRow, PlannedSet } from "./program-content";
import type { ProgramSetupValues } from "./program-setup";
import { ProgramSuggestions } from "./program-suggestions";
import { templateText } from "./program-templates";
import { SplitTemplate } from "./split-template";
import { WeekEditing } from "./week-editing";

const SETUP: ProgramSetupValues = {
  goal: "Lose fat",
  level: "beginner",
  trainingDays: 3,
  sessionMinutes: 60,
  language: "en",
  dailySteps: 6000,
  splitShape: "full-body",
  equipment: ["Dumbbells"],
};

function libraryExercise(
  id: string,
  name: string,
  overrides: Partial<LibraryExercise> = {},
): LibraryExercise {
  return {
    id,
    name,
    type: "cardio",
    unit: "time",
    perSide: false,
    pattern: null,
    role: null,
    primaryMuscles: [],
    secondaryMuscles: [],
    equipment: [],
    tags: [],
    cues: "",
    videoPath: null,
    archived: false,
    ...overrides,
  };
}

const BIKE = libraryExercise("bike", "Stationary bike");

function suggestionsOver(libraryExercises: LibraryExercise[]) {
  let next = 0;

  return new ProgramSuggestions({
    libraryExercises,
    newId: () => `id-${(next += 1)}`,
  });
}

function calendarIds(block: Block, kind: "session" | "cardio"): string[] {
  return Object.values(block.calendar).flatMap((entry) => {
    if (entry.kind === "session" && kind === "session")
      return [entry.sessionId];
    if (entry.kind === "cardio" && kind === "cardio") return [entry.cardioId];
    return [];
  });
}

describe("ProgramSuggestions", () => {
  it("suggests blocks per level", () => {
    // arrange
    const suggestions = suggestionsOver([]);

    // act
    const plans = (["beginner", "intermediate", "advanced"] as const).map(
      (level) =>
        suggestions
          .initialContent({ ...SETUP, level })
          .plan.blocks.map(({ type, weeks, calibrationWeek }) => ({
            type,
            weeks,
            calibrationWeek,
          })),
    );

    // assert
    expect(plans).toEqual([
      [
        { type: "foundation", weeks: 4, calibrationWeek: false },
        { type: "hypertrophy", weeks: 6, calibrationWeek: false },
        { type: "deload", weeks: 1, calibrationWeek: false },
      ],
      [
        { type: "hypertrophy", weeks: 6, calibrationWeek: true },
        { type: "deload", weeks: 1, calibrationWeek: false },
        { type: "hypertrophy", weeks: 6, calibrationWeek: false },
      ],
      [
        { type: "hypertrophy", weeks: 5, calibrationWeek: true },
        { type: "deload", weeks: 1, calibrationWeek: false },
        { type: "strength", weeks: 4, calibrationWeek: false },
        { type: "deload", weeks: 1, calibrationWeek: false },
      ],
    ]);
  });

  it("builds a beginner plan of three blocks with empty Full Body sessions", () => {
    // act
    const content = suggestionsOver([]).initialContent(SETUP);

    // assert
    expect(content.header).toEqual({ title: "", focus: "", personalNote: "" });
    expect(content.nutritionNotes).toBe("");
    expect(content.lifestyleNotes).toBe("");
    expect(content.plan.blocks.map((block) => block.type)).toEqual([
      "foundation",
      "hypertrophy",
      "deload",
    ]);
    expect(content.plan.blocks[0].sessions.map((s) => s.name)).toEqual([
      "Full Body A",
      "Full Body B",
      "Full Body C",
    ]);
    expect(
      content.plan.blocks.every((block) =>
        block.sessions.every((session) => session.rows.length === 0),
      ),
    ).toBe(true);
    expect(content.plan.blocks.map((block) => block.trainingDays)).toEqual([
      3, 3, 3,
    ]);
  });

  it("names the sessions from the split template and gives each its own origin", () => {
    // act
    const content = suggestionsOver([]).initialContent({
      ...SETUP,
      trainingDays: 4,
      splitShape: "upper-lower",
    });

    // assert
    const [session] = content.plan.blocks[0].sessions;
    expect(content.plan.blocks[0].sessions.map((s) => s.name)).toEqual([
      "Lower A",
      "Upper A",
      "Lower B",
      "Upper B",
    ]);
    expect(session.originId).toBe(session.id);
  });

  it("starts every session with an empty warm-up and the cool-down off", () => {
    // act
    const [session] = suggestionsOver([]).initialContent(SETUP).plan.blocks[0]
      .sessions;

    // assert
    expect(session.warmUp).toEqual({ items: [] });
    expect(session.coolDown).toEqual({ enabled: false, items: [] });
  });

  it("builds the sessions of the chosen split rather than the one the days suggest", () => {
    // act
    const content = suggestionsOver([]).initialContent({
      ...SETUP,
      trainingDays: 4,
      splitShape: "full-body",
    });

    // assert
    expect(content.plan.blocks[0].split.shape).toBe("full-body");
    expect(content.plan.blocks[0].sessions.map((s) => s.name)).toEqual([
      "Full Body A",
      "Full Body B",
      "Full Body C",
      "Full Body D",
    ]);
    expect(content.plan.blocks.map((block) => block.trainingDays)).toEqual([
      4, 4, 4,
    ]);
  });

  it("fills texts and settings from the setup", () => {
    // act
    const [block] = suggestionsOver([]).initialContent({
      ...SETUP,
      sessionMinutes: 45,
      dailySteps: 7000,
    }).plan.blocks;

    // assert
    expect(block).toMatchObject({
      weeks: 4,
      targetMinutes: 45,
      dailySteps: 7000,
      calibrationWeek: false,
      clientNote: "",
    });
    expect(block.split.shape).toBe("full-body");
    expect(block.split.name).toBe("");
    expect(block.split.text).toBe(SplitTemplate.of("full-body").text(3, "en"));
    expect(block.introText).toBe(templateText("block.foundation", "en"));
    expect(block.missedDayNote).not.toBe("");
  });

  it("starts a Romanian program from the Romanian texts", () => {
    // act
    const [block] = suggestionsOver([]).initialContent({
      ...SETUP,
      language: "ro",
    }).plan.blocks;

    // assert
    expect(block.introText).toBe(templateText(`block.${block.type}`, "ro"));
    expect(block.missedDayNote).toBe(templateText("missedDay", "ro"));
    expect(block.split.text).toBe(
      SplitTemplate.of(block.split.shape).text(SETUP.trainingDays, "ro"),
    );
  });

  it.each(["hypertrophy", "deload"] as const)(
    "gives a %s block added to a Romanian program a Romanian intro and missed-day note, and the earlier block's split text",
    (type) => {
      // arrange
      const setup: ProgramSetupValues = { ...SETUP, language: "ro" };
      const suggestions = suggestionsOver([]);
      const [previous] = suggestions.initialContent(setup).plan.blocks;

      // act
      const block = suggestions.newBlock(type, 4, { setup, previous });

      // assert
      expect(block.introText).toBe(templateText(`block.${type}`, "ro"));
      expect(block.missedDayNote).toBe(templateText("missedDay", "ro"));
      expect(block.split.text).toBe(previous.split.text);
    },
  );

  it("places default cardio from the library in a fresh block", () => {
    // act
    const [block] = suggestionsOver([BIKE]).initialContent({
      ...SETUP,
      level: "intermediate",
    }).plan.blocks;

    // assert
    expect(block.cardioSessions.map((cardio) => cardio.name)).toEqual([
      "Easy cardio",
      "Easy cardio",
      "Moderate cardio",
    ]);
    expect(block.cardioSessions[0].segments[0]).toMatchObject({
      kind: "steady",
      exerciseId: "bike",
    });
  });

  it("lays out the sessions and cardio of a fresh block on its split", () => {
    // act
    const [block] = suggestionsOver([]).initialContent(SETUP).plan.blocks;

    // assert
    const [a, b, c] = block.sessions.map((session) => session.id);
    const [easy, easyAgain] = block.cardioSessions.map((cardio) => cardio.id);
    expect(block.calendar).toEqual({
      mon: { kind: "session", sessionId: a },
      tue: { kind: "cardio", cardioId: easy },
      wed: { kind: "session", sessionId: b },
      thu: { kind: "cardio", cardioId: easyAgain },
      fri: { kind: "session", sessionId: c },
      sat: { kind: "rest" },
      sun: { kind: "rest" },
    });
  });

  it("keeps the sessions, calendar, cardio and split of the previous block in a deload, under new ids", () => {
    // act
    const [, previous, deload] = suggestionsOver([BIKE]).initialContent(SETUP)
      .plan.blocks;

    // assert
    expect(deload.type).toBe("deload");
    expect(deload.originId).not.toBe(previous.originId);
    expect(deload.id).not.toBe(previous.id);
    expect(deload.sessions[0].id).not.toBe(previous.sessions[0].id);
    expect(deload.sessions[0].originId).toBe(previous.sessions[0].originId);
    expect(deload.split).toEqual(previous.split);
    expect(deload.cardioSessions.map((cardio) => cardio.name)).toEqual(
      previous.cardioSessions.map((cardio) => cardio.name),
    );
    expect(deload.cardioSessions[0].id).not.toBe(previous.cardioSessions[0].id);
    expect(deload.cardioSessions[0].originId).toBe(
      previous.cardioSessions[0].originId,
    );
    const kinds = (block: Block) =>
      Object.values(block.calendar).map((entry) => entry.kind);
    expect(kinds(deload)).toEqual(kinds(previous));
    expect(calendarIds(deload, "cardio").sort()).toEqual(
      deload.cardioSessions.map((cardio) => cardio.id).sort(),
    );
    expect(calendarIds(deload, "session").sort()).toEqual(
      deload.sessions.map((session) => session.id).sort(),
    );
  });

  it("gives a deload the deload texts and the setup's session length and steps", () => {
    // act
    const [, , deload] = suggestionsOver([]).initialContent({
      ...SETUP,
      sessionMinutes: 30,
      dailySteps: 8000,
    }).plan.blocks;

    // assert
    expect(deload.introText).toBe(templateText("block.deload", "en"));
    expect(deload).toMatchObject({
      weeks: 1,
      calibrationWeek: false,
      clientNote: "",
      targetMinutes: 30,
      dailySteps: 8000,
    });
  });

  it("starts a loading block after another from its sessions, split and training days, with fresh cardio", () => {
    // act
    const [, deload, next] = suggestionsOver([BIKE]).initialContent({
      ...SETUP,
      level: "intermediate",
    }).plan.blocks;

    // assert
    expect(next.type).toBe("hypertrophy");
    expect(next.sessions.map((session) => session.originId)).toEqual(
      deload.sessions.map((session) => session.originId),
    );
    expect(next.sessions[0].id).not.toBe(deload.sessions[0].id);
    expect(next.split).toEqual(deload.split);
    expect(next.trainingDays).toBe(deload.trainingDays);
    expect(next.introText).toBe(templateText("block.hypertrophy", "en"));
    expect(next.cardioSessions.map((cardio) => cardio.name)).toEqual([
      "Easy cardio",
      "Easy cardio",
      "Moderate cardio",
    ]);
    expect(next.cardioSessions.map((cardio) => cardio.originId)).not.toContain(
      deload.cardioSessions[0].originId,
    );
    expect(calendarIds(next, "session")).toEqual(
      next.sessions.map((session) => session.id),
    );
  });
});

describe("ProgramSuggestions newBlock", () => {
  it("adds a block of the chosen type and weeks after the last one, from its sessions, without a calibration week", () => {
    // arrange
    const suggestions = suggestionsOver([BIKE]);
    const [previous] = suggestions.initialContent({
      ...SETUP,
      level: "intermediate",
    }).plan.blocks;

    // act
    const block = suggestions.newBlock("strength", 5, {
      setup: SETUP,
      previous,
    });

    // assert
    expect(block).toMatchObject({
      type: "strength",
      weeks: 5,
      calibrationWeek: false,
      trainingDays: previous.trainingDays,
      split: previous.split,
    });
    expect(block.sessions.map((session) => session.originId)).toEqual(
      previous.sessions.map((session) => session.originId),
    );
    expect(block.introText).toBe(templateText("block.strength", "en"));
  });

  it("prefills a Deload from the block before it, one week long", () => {
    // arrange
    const suggestions = suggestionsOver([]);
    const [previous] = suggestions.initialContent(SETUP).plan.blocks;

    // act
    const deload = suggestions.newBlock("deload", 1, {
      setup: SETUP,
      previous,
    });

    // assert
    expect(deload).toMatchObject({ type: "deload", weeks: 1 });
    expect(deload.sessions.map((session) => session.originId)).toEqual(
      previous.sessions.map((session) => session.originId),
    );
  });

  it("builds a first block from the setup when there is no block before it", () => {
    // act
    const block = suggestionsOver([]).newBlock("hypertrophy", 4, {
      setup: { ...SETUP, trainingDays: 4, splitShape: "upper-lower" },
    });

    // assert
    expect(block).toMatchObject({ type: "hypertrophy", weeks: 4 });
    expect(block.sessions.map((session) => session.name)).toEqual([
      "Lower A",
      "Upper A",
      "Lower B",
      "Upper B",
    ]);
  });
});

function squatRow(weightKg: number): ExerciseRow {
  return {
    id: "row-1",
    exerciseId: "squat",
    slot: "A",
    startSets: [3, 3, 3, 2].map((rir, index): PlannedSet => ({
      id: `set-${index + 1}`,
      kind: "working",
      start: { reps: { min: 6, max: 8 }, rir, weightKg },
    })),
    restSeconds: 90,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
  };
}

function withSquatInFirstSession(block: Block): Block {
  const [first, ...others] = block.sessions;

  return {
    ...block,
    sessions: [{ ...first, rows: [squatRow(70)] }, ...others],
  };
}

const SQUAT = libraryExercise("squat", "Back squat", {
  type: "resistance",
  unit: "reps",
  pattern: "squat",
  role: "main-compound",
  equipment: ["Barbell"],
});

describe("ProgramSuggestions newBlock rows", () => {
  it("copies the rows of the block before it with fresh ids and the new block's defaults", () => {
    // arrange
    const suggestions = suggestionsOver([SQUAT]);
    const previous = {
      ...withSquatInFirstSession(
        suggestions.initialContent(SETUP).plan.blocks[1],
      ),
      type: "hypertrophy" as const,
    };

    // act
    const block = suggestions.newBlock("strength", 4, {
      setup: SETUP,
      previous,
    });

    // assert
    const [copied] = block.sessions[0].rows;
    expect(copied.id).not.toBe("row-1");
    expect(copied.exerciseId).toBe("squat");
    expect(copied.restSeconds).toBe(150);
    expect(copied.startSets.map((set) => set.start.reps)).toEqual(
      [1, 2, 3, 4].map(() => ({ min: 3, max: 6 })),
    );
  });

  it("prefills a Deload's rows from the last week of the block before it", () => {
    // arrange
    const suggestions = suggestionsOver([SQUAT]);
    const previous = {
      ...withSquatInFirstSession(
        suggestions.initialContent(SETUP).plan.blocks[1],
      ),
      type: "hypertrophy" as const,
      weeks: 6,
    };

    // act
    const deload = suggestions.newBlock("deload", 1, {
      setup: { ...SETUP, level: "intermediate" },
      previous,
    });

    // assert
    expect(
      deload.sessions[0].rows[0].startSets.map((set) => set.start),
    ).toEqual(
      [1, 2].map(() => ({ reps: { min: 7, max: 8 }, rir: 4, weightKg: 65 })),
    );
  });
});

describe("ProgramSuggestions newBlock weeks", () => {
  const suggestions = suggestionsOver([]);

  function previousBlock(): Block {
    const built = suggestions.newBlock("hypertrophy", 6, { setup: SETUP });
    const [first, ...others] = built.sessions;
    const targets = { reps: { min: 8, max: 12 }, rir: 2 };
    const startSets: PlannedSet[] = [
      {
        id: "warm-up",
        kind: "warm-up",
        start: { reps: { min: 8, max: 8 }, rir: 2 },
      },
      { id: "top", kind: "working", start: { ...targets, weightKg: 50 } },
      ...["back-off-1", "back-off-2", "back-off-3"].map((id): PlannedSet => ({
        id,
        kind: "working",
        start: targets,
      })),
    ];
    const row = {
      ...squatRow(50),
      exerciseId: "e",
      restSeconds: 60,
      startSets,
    };

    return { ...built, sessions: [{ ...first, rows: [row] }, ...others] };
  }

  it("prefills a deload from the last week of the previous block with its warm-up sets and half its working sets at RIR 4 and lighter weights", () => {
    // arrange
    const previous = previousBlock();

    // act
    const deload = suggestions.newBlock("deload", 1, {
      setup: SETUP,
      previous,
    });

    // assert
    const [deloaded] = deload.sessions[0].rows;
    expect(
      deloaded.startSets.map(({ kind, start }) => ({ kind, start })),
    ).toEqual([
      { kind: "warm-up", start: { reps: { min: 8, max: 8 }, rir: 2 } },
      {
        kind: "working",
        start: { reps: { min: 11, max: 12 }, rir: 4, weightKg: 45 },
      },
      { kind: "working", start: { reps: { min: 12, max: 12 }, rir: 4 } },
    ]);
    expect(deload.sessions[0].id).not.toBe(previous.sessions[0].id);
    expect(deload.sessions[0].originId).toBe(previous.sessions[0].originId);
    expect(deload.originId).not.toBe(previous.originId);
    expect(deload.split).toEqual(previous.split);
  });

  it("starts a new loading block from the first week of the previous one, without its later weeks", () => {
    // arrange
    const built = previousBlock();
    const [first, ...others] = built.sessions;
    const context = { block: built, level: SETUP.level };
    const typed = WeekEditing.withTypedTargets(
      new WeekEditing({ newId: () => "added" }).withSetAdded(
        first.rows[0],
        4,
        context,
      ),
      { week: 3, setId: "top" },
      { weightKg: 60 },
    );
    const previous = {
      ...built,
      sessions: [{ ...first, rows: [typed] }, ...others],
    };

    // act
    const next = suggestions.newBlock("strength", 4, {
      setup: SETUP,
      previous,
    });

    // assert
    const [copied] = next.sessions[0].rows;
    expect(copied.startSets.map((set) => set.id)).toEqual([
      "warm-up",
      "top",
      "back-off-1",
      "back-off-2",
      "back-off-3",
    ]);
    expect(copied).not.toHaveProperty("weekChanges");
  });
});

describe("ProgramSuggestions proposedBlockAfter", () => {
  it("proposes a Deload after four or more weeks of Hypertrophy or Strength", () => {
    // act
    const proposals = [
      ProgramSuggestions.proposedBlockAfter({ type: "hypertrophy", weeks: 4 }),
      ProgramSuggestions.proposedBlockAfter({ type: "strength", weeks: 6 }),
    ];

    // assert
    expect(proposals).toEqual([
      { type: "deload", weeks: 1 },
      { type: "deload", weeks: 1 },
    ]);
  });

  it("proposes four weeks of Hypertrophy otherwise", () => {
    // act
    const proposals = [
      ProgramSuggestions.proposedBlockAfter(undefined),
      ProgramSuggestions.proposedBlockAfter({ type: "hypertrophy", weeks: 3 }),
      ProgramSuggestions.proposedBlockAfter({ type: "foundation", weeks: 6 }),
      ProgramSuggestions.proposedBlockAfter({ type: "deload", weeks: 1 }),
    ];

    // assert
    expect(proposals).toEqual(
      proposals.map(() => ({ type: "hypertrophy", weeks: 4 })),
    );
  });
});

describe("ProgramSuggestions suggestedBlocks", () => {
  it("names the blocks suggested for each level, as the plan starts with them", () => {
    // act
    const suggested = (["beginner", "advanced"] as const).map((level) =>
      ProgramSuggestions.suggestedBlocks(level),
    );

    // assert
    expect(suggested).toEqual([
      [
        { type: "foundation", weeks: 4 },
        { type: "hypertrophy", weeks: 6 },
        { type: "deload", weeks: 1 },
      ],
      [
        { type: "hypertrophy", weeks: 5 },
        { type: "deload", weeks: 1 },
        { type: "strength", weeks: 4 },
        { type: "deload", weeks: 1 },
      ],
    ]);
  });

  it("suggests the plan again from a block setup and her level alone, as the builder offers it once no block is left", () => {
    // act
    const blocks = suggestionsOver([]).initialContent({
      splitShape: "full-body",
      trainingDays: 3,
      sessionMinutes: 45,
      dailySteps: 7000,
      language: "en",
      level: "intermediate",
    }).plan.blocks;

    // assert
    expect(blocks.map(({ type }) => type)).toEqual([
      "hypertrophy",
      "deload",
      "hypertrophy",
    ]);
  });
});
