// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, screen, waitFor, within } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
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

const NARROW_SET_LINE = Object.assign(document.createElement("style"), {
  textContent: '[class~="[--remove-hint:hover]"] { --remove-hint: hover; }',
});

afterEach(() => {
  NARROW_SET_LINE.remove();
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

type User = ReturnType<typeof userEvent.setup>;

const SQUAT = "Back Squat";
const MOVE_HINT =
  "Arrow Up and Arrow Down move to the same field of the set above or below.";

function weekButton(exerciseName: string, week: number): HTMLElement {
  return within(weekList(exerciseName)).getByRole("button", {
    name: new RegExp(`^Week ${week}\\b`),
  });
}

async function openWeeks(
  user: User,
  exerciseName: string,
  weeks: readonly number[],
) {
  for (const week of weeks) await user.click(weekButton(exerciseName, week));
}

async function openSquatWeeks(user: User, weeks: readonly number[]) {
  await openSets(user, /^A /, SQUAT);
  await openWeeks(user, SQUAT, weeks);
}

function field(name: string): HTMLInputElement {
  return screen.getByRole("textbox", { name });
}

function checkbox(name: string): HTMLElement {
  return screen.getByRole("checkbox", { name });
}

function button(name: string | RegExp): HTMLElement {
  return screen.getByRole("button", { name });
}

function resetDialog(week: number): HTMLElement {
  return screen.getByRole("alertdialog", {
    name: `Reset week ${week} to what is suggested?`,
  });
}

async function resetWeek(user: User, week: number) {
  await user.click(button(`Reset week ${week}`));
  await user.click(
    within(resetDialog(week)).getByRole("button", { name: "Reset week" }),
  );
}

/** Its week is spoken from a visually hidden part, which jsdom joins without the space a browser keeps. */
function applyToAll(week: number): RegExp {
  return new RegExp(`^Apply to all working sets\\s*of week ${week}$`);
}

async function retype(user: User, input: HTMLElement, text: string) {
  await user.clear(input);
  await user.type(input, text);
}

function setLines(week: number): (string | null)[] {
  return within(screen.getByRole("table", { name: `Week ${week} sets` }))
    .getAllByRole("rowheader")
    .map((header) => header.textContent);
}

function weekLine(exerciseName: string, week: number): HTMLElement {
  return weekButton(exerciseName, week).closest("li")!;
}

function startingWith(
  sets: (row: ExerciseRow) => ExerciseRow["startSets"],
): (row: ExerciseRow) => ExerciseRow {
  return (row) => ({ ...row, startSets: sets(row) });
}

/** The squat's first warm-up set and its first `count` working sets. */
function warmUpAndWorking(count: number) {
  return startingWith((row) => [
    row.startSets.find((set) => set.kind === "warm-up")!,
    ...row.startSets.filter((set) => set.kind === "working").slice(0, count),
  ]);
}

function weekChangesOf(block: Block) {
  return rowOf(block, "squat").weekChanges ?? {};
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
    await openWeeks(user, "Exercise removed", [5]);

    // assert
    const lines = weekLines("Exercise removed");
    expect(lines).toHaveLength(6);
    expect(shownColumns(lines[0])).toMatchObject({
      Working: "4 sets × 6–10",
      Weight: "by RIR",
    });
    expect(
      within(screen.getByRole("table", { name: "Week 5 sets" }))
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toContain("Reps 8 or 8–10");
  });
});

describe("a week's sets", () => {
  it("opens weeks into their sets", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSets(user, /^A /, SQUAT);
    expect(weekButton(SQUAT, 5)).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("textbox", { name: /^Week 6 / }),
    ).not.toBeInTheDocument();

    // act
    await openWeeks(user, SQUAT, [6, 5]);

    // assert
    expect(weekButton(SQUAT, 6)).toHaveAttribute("aria-expanded", "true");
    const sets = screen.getByRole("table", { name: "Week 5 sets" });
    expect(
      within(sets)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual([
      "Set",
      "Warm-up",
      "Reps 8 or 8–10",
      "RIR",
      "kgWeight kg",
      "Remove",
    ]);
    expect(setLines(5)).toEqual([
      "WWarm-up set 1",
      "WWarm-up set 2",
      "1Set 1",
      "2Set 2",
      "3Set 3",
      "4Set 4",
    ]);
    expect(field("Week 5 set 1 reps")).toHaveAccessibleDescription(
      "Block default.",
    );
    expect(field("Week 6 set 1 reps")).toHaveAccessibleDescription(
      "Suggested.",
    );
    expect(field("Week 6 warm-up set 1 reps")).toHaveAccessibleDescription(
      "Same as week 5.",
    );
    const warmUpRir = within(sets).getByText(
      "Week 5 warm-up set 1 RIR: none on a warm-up set",
    );
    expect(warmUpRir.parentElement).toHaveTextContent(/^–/);
  });

  it("keeps a value typed in a later week to that week and gives it back when cleared", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [6, 7]);
    const suggested = field("Week 6 set 1 reps").value;
    const weekSeven = field("Week 7 set 1 reps").value;

    // act
    await retype(user, field("Week 6 set 1 reps"), "15");
    await user.keyboard("{Enter}");

    // assert
    expect(field("Week 6 set 1 reps")).toHaveFocus();
    expect(field("Week 6 set 1 reps")).toHaveValue("15");
    expect(field("Week 6 set 1 reps")).toHaveAccessibleDescription(
      "Set by you.",
    );
    expect(field("Week 6 set 2 reps")).toHaveValue(suggested);
    expect(field("Week 7 set 1 reps")).toHaveValue(weekSeven);
    expect(
      await screen.findByText("Week 6 set 1 reps 15."),
    ).toBeInTheDocument();
    expect(weekButton(SQUAT, 6)).toHaveAccessibleName(/Changed by you\.$/);
    expect(button("Reset week 6")).toBeInTheDocument();

    // act
    await user.clear(field("Week 6 set 1 reps"));
    await user.tab();

    // assert
    expect(field("Week 6 set 1 reps")).toHaveValue(suggested);
    expect(field("Week 6 set 1 reps")).toHaveAccessibleDescription(
      "Suggested.",
    );
    expect(
      screen.queryByRole("button", { name: "Reset week 6" }),
    ).not.toBeInTheDocument();
  });

  it("leaves the weight empty to pick it by RIR and lets a decimal weight typed in week 1 flow to later weeks", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [5, 6]);
    const weight = field("Week 5 set 1 weight in kg");
    expect(weight).toHaveValue("");
    expect(weight).toHaveAttribute("placeholder", "by RIR");
    expect(weight).toHaveAccessibleDescription(
      "Block default. No weight: the client finds it by RIR.",
    );
    expect(weight).toHaveAttribute("inputmode", "decimal");

    // act
    await user.type(weight, "22,5");
    await user.tab();

    // assert
    expect(weight).toHaveValue("22.5");
    expect(field("Week 6 set 1 weight in kg")).toHaveValue("22.5");
    expect(field("Week 6 set 1 weight in kg")).toHaveAccessibleDescription(
      "Suggested.",
    );
    expect(field("Week 6 set 2 weight in kg")).toHaveValue("");
    expect(
      await screen.findByText(
        "Week 5 set 1 weight 22.5 kg. Later weeks updated.",
      ),
    ).toBeInTheDocument();
  });

  it("adds a set that copies the last working set, to that week only, with focus on its warm-up checkbox", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [7]);
    await retype(user, field("Week 7 set 4 reps"), "10");
    await user.tab();

    // act
    await user.click(button("Add a set to week 7"));

    // assert
    expect(checkbox("Week 7 set 5 is a warm-up set")).toHaveFocus();
    expect(field("Week 7 set 5 reps")).toHaveValue("10");
    expect(field("Week 7 set 5 reps")).toHaveAccessibleDescription(
      "Set by you.",
    );
    expect(
      await screen.findByText("Set added to week 7, 5 working sets."),
    ).toBeInTheDocument();
    expect(weekButton(SQUAT, 7)).toHaveAccessibleName(/Changed by you\.$/);
    expect(weekButton(SQUAT, 8)).toHaveAccessibleName(/; 4 sets of /);
    expect(summaryOf(exerciseCard(SESSION, /^A /)).Progression).toMatch(
      /week 7 differs/,
    );

    // act
    await user.keyboard(" ");

    // assert
    expect(checkbox("Week 7 warm-up set 3 is a warm-up set")).toHaveFocus();
    expect(checkbox("Week 7 warm-up set 3 is a warm-up set")).toBeChecked();
    expect(shownColumns(weekLine(SQUAT, 7))["Warm-up"]).toBe("3 sets");

    // act
    await user.tab();

    // assert
    expect(field("Week 7 warm-up set 3 reps")).toHaveFocus();
  });

  it("gives a week without warm-up sets its first one through Set and the warm-up checkbox", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [6]);
    await user.click(button("Remove week 6 warm-up set 1"));
    await user.click(button("Remove week 6 warm-up set 1"));
    expect(shownColumns(weekLine(SQUAT, 6))["Warm-up"]).toBe("None");

    // act
    await user.click(button("Add a set to week 6"));
    await user.click(checkbox("Week 6 set 5 is a warm-up set"));

    // assert
    expect(setLines(6)).toEqual([
      "WWarm-up set 1",
      "1Set 1",
      "2Set 2",
      "3Set 3",
      "4Set 4",
    ]);
    expect(checkbox("Week 6 warm-up set 1 is a warm-up set")).toHaveFocus();
    expect(shownColumns(weekLine(SQUAT, 6))["Warm-up"]).toBe("1 set");
  });

  it("switches a set between warm-up and working with its checkbox, and focus follows the set", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [6]);

    // act
    await user.click(checkbox("Week 6 set 4 is a warm-up set"));

    // assert
    expect(setLines(6)).toEqual([
      "WWarm-up set 1",
      "WWarm-up set 2",
      "WWarm-up set 3",
      "1Set 1",
      "2Set 2",
      "3Set 3",
    ]);
    expect(checkbox("Week 6 warm-up set 3 is a warm-up set")).toHaveFocus();
    expect(checkbox("Week 6 warm-up set 3 is a warm-up set")).toBeChecked();
    expect(
      await screen.findByText("Week 6 set 4 is now a warm-up set."),
    ).toBeInTheDocument();
    expect(weekButton(SQUAT, 7)).toHaveAccessibleName(
      /2 warm-up sets; 4 sets of/,
    );

    // act
    await user.click(checkbox("Week 6 warm-up set 1 is a warm-up set"));

    // assert
    expect(setLines(6)).toEqual([
      "WWarm-up set 1",
      "WWarm-up set 2",
      "1Set 1",
      "2Set 2",
      "3Set 3",
      "4Set 4",
    ]);
    expect(checkbox("Week 6 set 1 is a warm-up set")).toHaveFocus();
    expect(checkbox("Week 6 set 1 is a warm-up set")).not.toBeChecked();
  });

  it("removes a set from that week only, hands focus to the next set and always keeps one working set", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [6]);

    // act
    await user.click(button("Remove week 6 set 2"));

    // assert
    expect(
      screen.queryByRole("textbox", { name: "Week 6 set 4 reps" }),
    ).not.toBeInTheDocument();
    expect(button("Remove week 6 set 2")).toHaveFocus();
    expect(
      await screen.findByText("Set 2 removed from week 6."),
    ).toBeInTheDocument();
    expect(weekButton(SQUAT, 7)).toHaveAccessibleName(/; 4 sets of/);

    // act
    await user.click(button("Remove week 6 set 2"));
    await user.click(button("Remove week 6 set 2"));

    // assert
    expect(
      screen.queryByRole("button", { name: "Remove week 6 set 1" }),
    ).not.toBeInTheDocument();
    expect(checkbox("Week 6 set 1 is a warm-up set")).toBeDisabled();
  });

  it("reads working sets that differ only in RIR as one kind of set, with their RIR from lowest to highest", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [6]);

    // act
    await retype(user, field("Week 6 set 4 RIR"), "1");
    await user.tab();

    // assert
    expect(field("Week 6 set 4 RIR")).toHaveAccessibleDescription(
      "Set by you.",
    );
    expect(weekButton(SQUAT, 6)).toHaveAccessibleName(
      /: 2 warm-up sets; 4 sets of [^;]+, RIR 1–3[,.]/,
    );
    expect(shownColumns(weekLine(SQUAT, 6)).RIR).toBe("1–3");
    expect(
      screen.queryByRole("button", { name: applyToAll(6) }),
    ).not.toBeInTheDocument();
    expect(
      summaryOf(exerciseCard(SESSION, /^A /)).Progression ?? "",
    ).not.toMatch(/week 6 differs/);
  });

  it("reads working sets that differ only in weight as different sets on the card and on the week alike", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [5]);

    // act
    await user.type(field("Week 5 set 1 weight in kg"), "30");
    await user.tab();

    // assert
    expect(summaryOf(exerciseCard(SESSION, /^A /)).Working).toBe(
      "4 sets, varied",
    );
    expect(shownColumns(weekLine(SQUAT, 5))).toMatchObject({
      Working: "1 set × 6–103 sets × 6–10",
      Weight: "30 kgby RIR",
    });
  });

  it("gives every working set of a week the first one's reps and weight with Apply to all working sets, and leaves each RIR", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [6]);
    const applyBeforeChange = screen.queryByRole("button", {
      name: applyToAll(6),
    });
    const secondRir = field("Week 6 set 2 RIR").value;
    await retype(user, field("Week 6 set 4 RIR"), "1");
    await retype(user, field("Week 6 set 1 weight in kg"), "30");
    await user.tab();
    const apply = button(applyToAll(6));

    // act
    await user.click(apply);

    // assert
    expect(applyBeforeChange).not.toBeInTheDocument();
    expect(apply).toHaveTextContent("Apply to all working sets of week 6");
    expect(field("Week 6 set 4 weight in kg")).toHaveValue("30");
    expect(field("Week 6 set 4 weight in kg")).toHaveAccessibleDescription(
      "Set by you.",
    );
    expect(field("Week 6 set 4 RIR")).toHaveValue("1");
    expect(field("Week 6 set 2 RIR")).toHaveValue(secondRir);
    expect(
      screen.queryByRole("button", { name: applyToAll(6) }),
    ).not.toBeInTheDocument();
    expect(button("Add a set to week 6")).toHaveFocus();
  });

  it("clears the weight of every working set with Apply to all working sets when the first one has none", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [6]);
    await retype(user, field("Week 6 set 2 weight in kg"), "60");
    await user.tab();

    // act
    await user.click(button(applyToAll(6)));

    // assert
    for (const set of [1, 2, 3, 4]) {
      expect(field(`Week 6 set ${set} weight in kg`)).toHaveValue("");
    }
    expect(
      screen.queryByRole("button", { name: applyToAll(6) }),
    ).not.toBeInTheDocument();
  });

  it("offers no Apply to all working sets in a later week where matching would change nothing", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [5]);
    await retype(user, field("Week 5 set 2 weight in kg"), "60");
    await user.tab();

    // act
    await openWeeks(user, SQUAT, [6]);

    // assert
    expect(field("Week 6 set 1 weight in kg")).toHaveValue("");
    expect(field("Week 6 set 2 weight in kg")).not.toHaveValue("");
    expect(button(applyToAll(5))).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: applyToAll(6) }),
    ).not.toBeInTheDocument();
  });

  it("gives a week back to its suggestions with one reset", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [7]);
    const suggestedRir = field("Week 7 set 1 RIR").value;
    await user.click(button("Add a set to week 7"));
    await retype(user, field("Week 7 set 1 RIR"), "1");
    await user.tab();

    // act
    await user.click(button("Reset week 7"));

    // assert
    expect(
      within(resetDialog(7))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["1 typed value", "1 set added"]);

    // act
    await user.click(
      within(resetDialog(7)).getByRole("button", { name: "Reset week" }),
    );

    // assert
    expect(
      screen.queryByRole("textbox", { name: "Week 7 set 5 reps" }),
    ).not.toBeInTheDocument();
    expect(field("Week 7 set 1 RIR")).toHaveValue(suggestedRir);
    await waitFor(() => expect(weekButton(SQUAT, 7)).toHaveFocus());
    expect(
      await screen.findByText("Week 7 back to suggested."),
    ).toBeInTheDocument();
  });

  it("names the Remove button on keyboard focus while the set line is wide", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [7]);
    field("Week 7 set 1 weight in kg").focus();

    // act
    await user.tab();

    // assert
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Remove set");
  });

  it("keeps the Remove hint for hover on a narrow set line, where it would cover the set", async () => {
    // arrange
    document.head.append(NARROW_SET_LINE);
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [7]);
    field("Week 7 set 1 weight in kg").focus();

    // act
    await user.tab();

    // assert
    expect(
      screen.getByRole("button", { name: "Remove week 7 set 1" }),
    ).toHaveFocus();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("keeps a week as it is when the coach cancels the reset", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [7]);
    await retype(user, field("Week 7 set 1 RIR"), "1");
    await user.tab();
    await user.click(button("Reset week 7"));

    // act
    await user.click(
      within(resetDialog(7)).getByRole("button", { name: "Cancel" }),
    );

    // assert
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(field("Week 7 set 1 RIR")).toHaveValue("1");
    await waitFor(() => expect(button("Reset week 7")).toHaveFocus());
  });

  it("clears text a field refused with the week reset", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [7]);
    const suggested = field("Week 7 set 1 reps").value;
    await retype(user, field("Week 7 set 2 RIR"), "1");
    await retype(user, field("Week 7 set 1 reps"), "many");
    await user.tab();

    // act
    await resetWeek(user, 7);

    // assert
    expect(field("Week 7 set 1 reps")).toHaveValue(suggested);
    expect(field("Week 7 set 1 reps")).not.toBeInvalid();
    expect(
      screen.queryByText("Use a number or a range like 8–12"),
    ).not.toBeInTheDocument();
  });

  it("clears text a field refused with Reset to block defaults", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSets(user, /^A /, SQUAT);
    const defaultRest = field("Rest between sets").value;
    await retype(user, field("Rest between sets"), "soon");
    await user.tab();

    // act
    await user.click(button(`${SQUAT} actions`));
    await user.click(
      await screen.findByRole("menuitem", { name: "Reset to block defaults" }),
    );

    // assert
    expect(field("Rest between sets")).toHaveValue(defaultRest);
    expect(field("Rest between sets")).not.toBeInvalid();
    expect(
      screen.queryByText("Use seconds or m:ss like 1:30"),
    ).not.toBeInTheDocument();
  });

  it("commits on blur, restores with Escape and flags text it cannot read", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [8]);
    const rir = field("Week 8 set 1 RIR");
    const suggested = rir.value;

    // act
    await retype(user, rir, "1");
    await user.keyboard("{Escape}");

    // assert
    expect(rir).toHaveValue(suggested);

    // act
    await retype(user, rir, "soon");
    await user.tab();

    // assert
    expect(rir).toHaveAccessibleDescription(
      "Suggested. Use one whole number, like 2",
    );
    expect(
      screen.queryByRole("button", { name: "Reset week 8" }),
    ).not.toBeInTheDocument();

    // act
    await retype(user, rir, "2–3");
    await user.tab();

    // assert
    expect(rir).toHaveAccessibleDescription(
      "Suggested. Use one whole number, like 2",
    );
    expect(rir).toHaveAttribute("inputmode", "numeric");
  });

  it("moves to the same column of the set above or below with Arrow Up and Arrow Down, across open weeks", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [5, 6]);
    field("Week 6 set 1 RIR").focus();

    // act
    await user.keyboard("{ArrowUp}");

    // assert
    expect(field("Week 5 set 4 RIR")).toHaveFocus();

    // act
    await user.keyboard("{ArrowDown}{ArrowDown}");

    // assert
    expect(field("Week 6 set 2 RIR")).toHaveFocus();
    expect(
      screen.getByRole("table", { name: "Week 6 sets" }),
    ).toHaveAccessibleDescription(MOVE_HINT);
  });

  it("moves between the warm-up switches with the arrows too, and leaves an arrow with a modifier key to the browser", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [6]);
    checkbox("Week 6 set 2 is a warm-up set").focus();

    // act
    await user.keyboard("{ArrowUp}");

    // assert
    expect(checkbox("Week 6 set 1 is a warm-up set")).toHaveFocus();

    // act
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");

    // assert
    expect(checkbox("Week 6 set 1 is a warm-up set")).toHaveFocus();
  });

  it("numbers the weeks by the plan and suggests later weeks from a weight typed in the first week", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [5, 6]);

    // act
    await user.type(field("Week 5 set 1 weight in kg"), "60");
    await user.tab();

    // assert
    expect(field("Week 5 set 1 weight in kg")).toHaveAccessibleDescription(
      "Set by you.",
    );
    expect(field("Week 6 set 1 weight in kg")).toHaveValue("60");
    expect(field("Week 6 set 1 weight in kg")).toHaveAccessibleDescription(
      "Suggested.",
    );
    expect(summaryOf(exerciseCard(SESSION, /^A /))).toHaveProperty(
      "Progression",
    );
  });

  it("shows the calibration week like any other week, with its weight found by RIR and weights led by the week after it", async () => {
    // arrange
    const calibrating = { ...hypertrophyBlock(), calibrationWeek: true };
    const { user } = renderWorkspace({ block: calibrating, plan: BEFORE });

    // act
    await openSquatWeeks(user, [5, 6]);

    // assert
    expect(
      screen.queryByRole("textbox", { name: "Week 5 set 1 weight in kg" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "Week 5 set 1 weight: none, the client finds it by RIR in the calibration week",
      ),
    ).toBeInTheDocument();
    expect(field("Week 5 set 1 reps")).toBeInTheDocument();
    expect(field("Week 6 set 1 weight in kg")).toHaveAttribute(
      "placeholder",
      "by RIR",
    );
    expect(legend(SQUAT)).toHaveTextContent(
      "Set by you. Later weeks follow week 5 (weights: week 6) and keep their own changes.",
    );
  });

  it("sets the progression rule in Details, where Custom makes every week repeat the first", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    const card = exerciseCard(SESSION, /^A /);
    await user.click(
      within(card).getByRole("button", { name: /^Details\s*for Back Squat$/ }),
    );

    // act
    await user.click(
      within(card).getByRole("combobox", { name: "Progression" }),
    );
    await user.click(await screen.findByRole("option", { name: "Custom" }));
    await openSquatWeeks(user, [7]);

    // assert
    expect(field("Week 7 set 1 reps")).toHaveValue("6–10");
    expect(field("Week 7 set 1 reps")).toHaveAccessibleDescription(
      "Same as week 5.",
    );
    expect(legend(SQUAT).textContent).toBe(
      "Set by you. Later weeks repeat week 5 and keep their own changes.",
    );
  });

  it("names every control by its week and set", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });

    // act
    await openSquatWeeks(user, [5]);

    // assert
    expect(field("Week 5 set 1 weight in kg")).toBeInTheDocument();
    expect(field("Week 5 warm-up set 1 reps")).toBeInTheDocument();
    expect(checkbox("Week 5 set 2 is a warm-up set")).toBeInTheDocument();
    expect(button("Remove week 5 set 2")).toBeInTheDocument();
    expect(button("Add a set to week 5")).toBeInTheDocument();
    expect(
      screen.getByRole("table", { name: "Week 5 sets" }),
    ).toHaveAccessibleDescription(MOVE_HINT);
  });

  it("describes a field by where its value comes from", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [5]);

    // act
    await retype(user, field("Week 5 set 1 reps"), "8");
    await user.tab();

    // assert
    expect(field("Week 5 set 1 reps")).toHaveAccessibleDescription(
      "Set by you.",
    );
    expect(weekButton(SQUAT, 5)).toHaveAccessibleName(/Changed by you\.$/);
  });

  it("announces every change", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [5, 7]);
    const status = screen.getByRole("status");
    const announced: string[] = [];
    const record = async () => {
      await waitFor(() => expect(status.textContent).not.toBe(""));
      announced.push(status.textContent ?? "");
    };

    // act
    await user.type(field("Week 7 set 1 weight in kg"), "60");
    await user.tab();
    await record();
    await user.click(button(applyToAll(7)));
    await record();
    await user.clear(field("Week 7 set 1 weight in kg"));
    await user.tab();
    await record();
    await user.click(button("Add a set to week 7"));
    await record();
    await user.click(button("Remove week 7 set 2"));
    await record();
    await user.click(checkbox("Week 7 set 1 is a warm-up set"));
    await record();
    await resetWeek(user, 7);
    await record();
    await user.type(field("Week 5 set 1 weight in kg"), "60");
    await user.tab();
    await record();

    // assert
    expect(announced).toEqual([
      "Week 7 set 1 weight 60 kg.",
      "Week 7: every working set now matches set 1.",
      "Week 7 set 1 weight back to suggested.",
      "Set added to week 7, 5 working sets.",
      "Set 2 removed from week 7.",
      "Week 7 set 1 is now a warm-up set.",
      "Week 7 back to suggested.",
      "Week 5 set 1 weight 60 kg. Later weeks updated.",
    ]);
  });

  it("says which weeks went back to week 5's sets when a week-5 change leaves them without a working set", async () => {
    // arrange
    const block = withRow(hypertrophyBlock(), "squat", warmUpAndWorking(2));
    const { user, changes } = renderWorkspace({ block, plan: BEFORE });
    await openSquatWeeks(user, [5, 7]);
    await user.type(field("Week 7 warm-up set 1 weight in kg"), "30");
    await user.click(button("Remove week 7 set 2"));

    // act
    await user.click(button("Remove week 5 set 1"));

    // assert
    expect(
      await screen.findByText(
        "Set 1 removed from week 5. Week 7 is back to week 5's sets.",
      ),
    ).toBeInTheDocument();
    expect(setLines(7)).toEqual(["WWarm-up set 1", "1Set 1"]);
    expect(field("Week 7 warm-up set 1 weight in kg")).toHaveValue("30");
    expect(weekChangesOf(changes.at(-1)!)[3]?.removed).toBeUndefined();
  });

  it("says the same when a week-5 set switched to a warm-up set leaves a later week without a working set", async () => {
    // arrange
    const block = withRow(hypertrophyBlock(), "squat", warmUpAndWorking(2));
    const { user } = renderWorkspace({ block, plan: BEFORE });
    await openSquatWeeks(user, [5, 7]);
    await user.click(button("Remove week 7 set 2"));

    // act
    await user.click(checkbox("Week 5 set 1 is a warm-up set"));

    // assert
    expect(
      await screen.findByText(
        "Week 5 set 1 is now a warm-up set. Week 7 is back to week 5's sets.",
      ),
    ).toBeInTheDocument();
    expect(setLines(7)).toEqual(["WWarm-up set 1", "WWarm-up set 2", "1Set 1"]);
  });

  it("says the same when resetting week 5 takes away the set a later week kept", async () => {
    // arrange
    const block = withRow(hypertrophyBlock(), "squat", warmUpAndWorking(2));
    const { user } = renderWorkspace({ block, plan: BEFORE });
    await openSquatWeeks(user, [5, 7]);
    await user.click(button("Add a set to week 5"));
    await user.click(button("Remove week 7 set 1"));
    await user.click(button("Remove week 7 set 1"));

    // act
    await resetWeek(user, 5);

    // assert
    expect(
      await screen.findByText(
        "Week 5 back to suggested. Week 7 is back to week 5's sets.",
      ),
    ).toBeInTheDocument();
    expect(setLines(7)).toEqual(["WWarm-up set 1", "1Set 1", "2Set 2"]);
  });

  it("shows the weight problem at a field that refuses its text", async () => {
    // arrange
    const { user, changes } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [6]);
    const weight = field("Week 6 set 1 weight in kg");

    // act
    await user.type(weight, "abc");
    await user.tab();

    // assert
    const line = weight.closest("tr")!;
    expect(line).toHaveTextContent("Use a weight in kg, or leave it empty");
    expect(weight).toHaveAttribute("aria-invalid", "true");
    expect(changes).toHaveLength(0);

    // act
    await retype(user, weight, "60,5");
    await user.tab();

    // assert
    expect(
      screen.queryByText("Use a weight in kg, or leave it empty"),
    ).not.toBeInTheDocument();
    const typed = weekChangesOf(changes.at(-1)!)[2]?.typed ?? {};
    expect(Object.values(typed)).toEqual([{ weightKg: 60.5 }]);
  });

  it("offers no Remove and a disabled checkbox on a week's only working set", async () => {
    // arrange
    const block = withRow(hypertrophyBlock(), "squat", warmUpAndWorking(1));
    const { user } = renderWorkspace({ block, plan: BEFORE });

    // act
    await openSquatWeeks(user, [5]);

    // assert
    expect(
      screen.queryByRole("button", { name: "Remove week 5 set 1" }),
    ).not.toBeInTheDocument();
    expect(checkbox("Week 5 set 1 is a warm-up set")).toBeDisabled();
    expect(button("Remove week 5 warm-up set 1")).toBeInTheDocument();
    expect(
      checkbox("Week 5 warm-up set 1 is a warm-up set"),
    ).not.toBeDisabled();
  });

  it("reaches every control of the panel with the keyboard", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [5]);
    await retype(user, field("Week 5 set 1 RIR"), "1");
    await user.tab();
    const setControls = (set: string, rir: boolean) => [
      checkbox(`Week 5 ${set} is a warm-up set`),
      field(`Week 5 ${set} reps`),
      ...(rir ? [field(`Week 5 ${set} RIR`)] : []),
      field(`Week 5 ${set} weight in kg`),
      button(`Remove week 5 ${set}`),
    ];
    const expected = [
      weekButton(SQUAT, 5),
      button("Reset week 5"),
      ...setControls("warm-up set 1", false),
      ...setControls("warm-up set 2", false),
      ...["set 1", "set 2", "set 3", "set 4"].flatMap((set) =>
        setControls(set, true),
      ),
      button("Add a set to week 5"),
      ...[6, 7, 8, 9, 10].map((week) => weekButton(SQUAT, week)),
      screen.getByRole("textbox", { name: "Rest between sets" }),
    ];
    within(exerciseCard(SESSION, /^A /))
      .getByRole("button", { name: /^Sets\s*for Back Squat$/ })
      .focus();

    // act
    const reached: Element[] = [];
    for (let step = 0; step < 60; step += 1) {
      await user.tab();
      reached.push(document.activeElement!);
    }
    weekButton(SQUAT, 6).focus();
    await user.keyboard("{Enter}");
    checkbox("Week 6 set 4 is a warm-up set").focus();
    await user.keyboard(" ");

    // assert
    const start = reached.indexOf(expected[0]);
    expect(reached.slice(start, start + expected.length)).toEqual(expected);
    expect(weekButton(SQUAT, 6)).toHaveAttribute("aria-expanded", "true");
    expect(checkbox("Week 6 warm-up set 3 is a warm-up set")).toBeChecked();
  });

  it("drops text she has not left when the week or the set goes", async () => {
    // arrange
    const { user } = renderWorkspace({
      block: hypertrophyBlock(),
      plan: BEFORE,
    });
    await openSquatWeeks(user, [7]);
    await retype(user, field("Week 7 set 1 RIR"), "1");
    await user.tab();
    await user.type(field("Week 7 set 2 weight in kg"), "55");

    // act
    await resetWeek(user, 7);

    // assert
    expect(field("Week 7 set 2 weight in kg")).toHaveValue("");

    // act
    await user.type(field("Week 7 set 4 weight in kg"), "55");
    await user.click(button("Remove week 7 set 4"));

    // assert
    expect(
      screen.queryByRole("textbox", { name: "Week 7 set 4 weight in kg" }),
    ).not.toBeInTheDocument();
  });
});
