// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  WeekEditing,
  type Block,
  type ExerciseRow,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  exerciseCard,
  newBlock,
  renderWorkspace,
  resetIds,
  stubBrowserApis,
} from "~test-support/program-session-harness";

const SESSION = "Full Body A";

beforeEach(() => {
  resetIds();
  stubBrowserApis();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function hypertrophyBlock(weeks = 6): Block {
  return {
    ...newBlock({
      rows: [
        ["squat", "A"],
        ["lateral", "C"],
        ["plank", "D"],
      ],
    }),
    weeks,
  };
}

const BEFORE = { before: [newBlock()] };

function withRow(
  block: Block,
  exerciseId: string,
  change: (row: ExerciseRow) => ExerciseRow,
): Block {
  const [first, ...others] = block.sessions;

  return {
    ...block,
    sessions: [
      {
        ...first,
        rows: first.rows.map((row) =>
          row.exerciseId === exerciseId ? change(row) : row,
        ),
      },
      ...others,
    ],
  };
}

function rowOf(block: Block, exerciseId: string): ExerciseRow {
  return block.sessions[0].rows.find((row) => row.exerciseId === exerciseId)!;
}

function workingWeight(weightKg: number) {
  return (row: ExerciseRow): ExerciseRow => ({
    ...row,
    startSets: row.startSets.map((set) =>
      set.kind === "working"
        ? { ...set, start: { ...set.start, weightKg } }
        : set,
    ),
  });
}

function weekList(exerciseName: string): HTMLElement {
  return screen.getByRole("list", {
    name: `Sets for ${exerciseName}, week by week`,
  });
}

function weekLines(exerciseName: string): HTMLElement[] {
  return within(weekList(exerciseName)).getAllByRole("listitem");
}

function weekToggle(line: HTMLElement): HTMLElement {
  return line.querySelector<HTMLElement>("[data-week-toggle]")!;
}

/** The terms and values a closed week shows; they are hidden from assistive technology, which hears the toggle's name instead. */
function shownColumns(line: HTMLElement): Record<string, string> {
  const terms = [...line.querySelectorAll("dt")];

  return Object.fromEntries(
    terms.map((term) => [
      term.textContent ?? "",
      term.nextElementSibling?.textContent ?? "",
    ]),
  );
}

function legend(exerciseName: string): HTMLElement {
  return within(
    weekList(exerciseName).closest<HTMLElement>("[data-panel]")!,
  ).getByText(/^Set by you\./);
}

async function openSets(
  user: ReturnType<typeof renderWorkspace>["user"],
  position: RegExp,
  exerciseName: string,
) {
  await user.click(
    within(exerciseCard(SESSION, position)).getByRole("button", {
      name: new RegExp(`^Sets\\s*for ${exerciseName}$`),
    }),
  );
}

function summaryOf(card: HTMLElement): Record<string, string> {
  const terms = within(card).getAllByRole("term");
  const values = within(card).getAllByRole("definition");

  return Object.fromEntries(
    terms.map((term, index) => [
      term.textContent ?? "",
      values[index].textContent ?? "",
    ]),
  );
}

describe("the Sets panel", () => {
  it("lists every week of the block as one line of its sets, week 1 included", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });

    // act
    await openSets(user, /^A /, "Back Squat");

    // assert
    const lines = weekLines("Back Squat");
    expect(lines).toHaveLength(6);
    expect(lines[0]).toHaveTextContent(/^Week 5/);
    expect(shownColumns(lines[0])).toEqual({
      "Warm-up": "2 sets",
      Working: "4 sets × 6–10",
      RIR: "2–3",
      Weight: "by RIR",
    });
    const rest = screen.getByRole("textbox", { name: "Rest between sets" });
    const list = weekList("Back Squat");
    const legendText = legend("Back Squat");
    expect(
      list.compareDocumentPosition(legendText) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      legendText.compareDocumentPosition(rest) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("opens one panel of a card at a time", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    const card = exerciseCard(SESSION, /^A /);
    await openSets(user, /^A /, "Back Squat");

    // act
    await user.click(
      within(card).getByRole("button", { name: /^Details\s*for Back Squat$/ }),
    );

    // assert
    expect(
      within(card).getByRole("button", { name: /^Details\s*for Back Squat$/ }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(
      within(card).getByRole("button", { name: /^Sets\s*for Back Squat$/ }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("list", { name: /^Sets for Back Squat/ }),
    ).not.toBeInTheDocument();
  });

  it("shows each week's date once the program has a day 1", async () => {
    // arrange
    const dayOne = new Date(2026, 11, 4, 12).toISOString();
    const dated = renderWorkspace({
      block: hypertrophyBlock(),
      plan: { ...BEFORE, dayOne },
    });
    await openSets(dated.user, /^A /, "Back Squat");
    const [datedLine] = weekLines("Back Squat");
    const datedText = datedLine.textContent;
    const datedName = weekToggle(datedLine).textContent;
    cleanup();
    const undated = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });

    // act
    await openSets(undated.user, /^A /, "Back Squat");

    // assert
    const [undatedLine] = weekLines("Back Squat");
    expect(datedText).toContain("1 Jan");
    expect(datedName).toContain("Week 5, from 1 January");
    expect(undatedLine).not.toHaveTextContent("1 Jan");
    expect(weekToggle(undatedLine).textContent).not.toContain("from");
  });

  it("names the reps column for seconds for a timed exercise", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });

    // act
    await openSets(user, /^D /, "Plank");

    // assert
    const [firstLine] = weekLines("Plank");
    expect(shownColumns(firstLine).Working).toMatch(/ s$/);
    expect(weekToggle(firstLine).textContent).toMatch(/sets of [\d–]+ s/);
  });

  it("adds a Progression item to the card's summary once something moves across the weeks", () => {
    // arrange
    const weighted = withRow(hypertrophyBlock(), "squat", workingWeight(60));

    // act
    renderWorkspace({ block: weighted, plan: BEFORE });
    const progressing = summaryOf(exerciseCard(SESSION, /^A /));
    cleanup();
    renderWorkspace({
      block: withRow(hypertrophyBlock(1), "squat", workingWeight(60)),
      plan: BEFORE,
    });
    const oneWeek = summaryOf(exerciseCard(SESSION, /^A /));

    // assert
    expect(progressing.Progression).toMatch(/60 to \d+(\.\d+)? kg/);
    expect(oneWeek).not.toHaveProperty("Progression");
  });

  it("shows why a week is held on its line", async () => {
    // arrange
    const held = withRow(hypertrophyBlock(), "squat", workingWeight(30));
    const { user } = renderWorkspace({ block: held, plan: BEFORE });

    // act
    await openSets(user, /^A /, "Back Squat");

    // assert
    const lastLine = weekLines("Back Squat")[5];
    expect(lastLine).toHaveTextContent("Next step too large · stays at 30 kg");
    expect(weekToggle(lastLine).textContent).toContain(
      "Next step too large · stays at 30 kg.",
    );
  });

  it("shows the calibration week with its badge, and names week 2 as where weights come from", async () => {
    // arrange
    const calibrating = { ...hypertrophyBlock(), calibrationWeek: true };
    const { user } = renderWorkspace({ block: calibrating, plan: BEFORE });

    // act
    await openSets(user, /^A /, "Back Squat");

    // assert
    const [firstLine] = weekLines("Back Squat");
    expect(shownColumns(firstLine).Weight).toBe("Calibration");
    expect(weekToggle(firstLine).textContent).toContain("Calibration week.");
    expect(legend("Back Squat")).toHaveTextContent("(weights: week 6)");
  });

  it("says later weeks repeat week 1 under a custom rule", async () => {
    // arrange
    const custom = withRow(hypertrophyBlock(), "squat", (row) => ({
      ...row,
      progression: { kind: "custom", text: "Add a rep each week" },
    }));
    const { user } = renderWorkspace({ block: custom, plan: BEFORE });

    // act
    await openSets(user, /^A /, "Back Squat");
    await openSets(user, /^C /, "Lateral Raises");

    // assert
    expect(legend("Back Squat")).toHaveTextContent("repeat week 5");
    expect(legend("Lateral Raises")).toHaveTextContent("follow week 5");
  });

  it("shows a Deload block as the same list with its one week", async () => {
    // arrange
    const deload: Block = { ...hypertrophyBlock(), type: "deload", weeks: 1 };
    const { user } = renderWorkspace({ block: deload, plan: BEFORE });

    // act
    await openSets(user, /^A /, "Back Squat");

    // assert
    expect(weekLines("Back Squat")).toHaveLength(1);
    expect(legend("Back Squat").textContent).toBe("Set by you.");
  });

  it("removes the lines of dropped weeks and shows them again with her changes when the block grows back", async () => {
    // arrange
    const changedInWeekSix = (block: Block) =>
      withRow(block, "squat", (row) =>
        WeekEditing.withTypedTargets(
          row,
          {
            week: 6,
            setId: row.startSets.find((set) => set.kind === "working")!.id,
          },
          { rir: 1 },
        ),
      );
    const shortened = renderWorkspace({
      block: changedInWeekSix(hypertrophyBlock(4)),
      plan: BEFORE,
    });
    await openSets(shortened.user, /^A /, "Back Squat");
    const shortenedLines = weekLines("Back Squat").length;
    cleanup();
    const grown = renderWorkspace({
      block: changedInWeekSix(hypertrophyBlock(6)),
      plan: BEFORE,
    });

    // act
    await openSets(grown.user, /^A /, "Back Squat");

    // assert
    const lines = weekLines("Back Squat");
    expect(shortenedLines).toBe(4);
    expect(lines).toHaveLength(6);
    expect(weekToggle(lines[5]).textContent).toMatch(/Changed by you\.$/);
  });

  it("takes the rest as seconds or m:ss and refuses other text", async () => {
    // arrange
    const block = hypertrophyBlock();
    const { user, changes } = renderWorkspace({ block, plan: BEFORE });
    await openSets(user, /^A /, "Back Squat");
    const rest = screen.getByRole("textbox", { name: "Rest between sets" });

    // act
    await user.clear(rest);
    await user.type(rest, "1:15");
    await user.tab();
    const afterRest = changes.length;
    await user.clear(rest);
    await user.type(rest, "abc");
    await user.tab();

    // assert
    const saved = rowOf(changes[afterRest - 1], "squat");
    expect(saved.restSeconds).toBe(75);
    expect(saved.touched).toContain("restSeconds");
    expect(summaryOf(exerciseCard(SESSION, /^A /)).Rest).toBe("1:15");
    expect(
      screen.getByText("Use seconds or m:ss like 1:30"),
    ).toBeInTheDocument();
    expect(changes).toHaveLength(afterRest);
  });

  it("opens for an exercise that is no longer in her library", async () => {
    // arrange
    const missing = withRow(hypertrophyBlock(), "squat", (row) => ({
      ...row,
      exerciseId: "gone",
    }));
    const { user } = renderWorkspace({ block: missing, plan: BEFORE });

    // act
    await openSets(user, /^A /, "Exercise removed");

    // assert
    const lines = weekLines("Exercise removed");
    expect(lines).toHaveLength(6);
    expect(shownColumns(lines[0])).toMatchObject({
      Working: "4 sets × 6–10",
      Weight: "by RIR",
    });
  });
});
