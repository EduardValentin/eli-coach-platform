// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import type {
  CardioSession,
  ExerciseRow,
  LibraryExercise,
  Session,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { weekViewAt } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-view";
import { DOCUMENT_TERM_CLASS } from "~/shared/design-system/lib";
import { examplePublishedPage } from "~test-support/published-program-page";

import { CardioDayPage } from "./cardio-day-page";
import { documentReadingOf, type DocumentReading } from "./document-reading";
import {
  isCardioDay,
  samePrintedDay,
  trainingDays,
  type CardioDay,
  type SessionDay,
} from "./document-weeks";
import { ExerciseLinksProvider, type ExerciseHrefOf } from "./exercise-links";
import { StrengthDayPage } from "./strength-day-page";

const TIME_ZONE = "Europe/Bucharest";

const VIEWER_ADDRESS = "https://app.example/client/exercises";

const clientsHref: ExerciseHrefOf = (exercise) =>
  `${VIEWER_ADDRESS}/${exercise.id}`;

const [BASE] = examplePublishedPage().reading.libraryExercises;

function exercise(
  id: string,
  name: string,
  changes: Partial<LibraryExercise> = {},
): LibraryExercise {
  return { ...BASE, id, name, ...changes };
}

const LIBRARY: LibraryExercise[] = [
  exercise("squat", "Barbell Back Squat"),
  exercise("goblet", "Goblet Squat"),
  exercise("press", "Leg Press"),
  exercise("row", "Seated Cable Row"),
  exercise("bench", "Dumbbell Bench Press"),
  exercise("split-squat", "Bulgarian Split Squat", { perSide: true }),
  exercise("plank", "Plank", { unit: "time" }),
  exercise("cat-cow", "Cat-Cow"),
  exercise("stretch", "Hamstring Stretch"),
  exercise("walk", "Treadmill Walk", { type: "cardio", unit: "time" }),
  exercise("bike", "Assault Bike", { type: "cardio", unit: "time" }),
];

function workingSets(id: string, count: number): ExerciseRow["startSets"] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${id}-set-${index + 1}`,
    kind: "working",
    start: { reps: { min: 8, max: 10 }, rir: 2 },
  }));
}

function row(
  id: string,
  exerciseId: string,
  changes: Partial<ExerciseRow> = {},
): ExerciseRow {
  return {
    id,
    exerciseId,
    slot: "A",
    startSets: workingSets(id, 2),
    restSeconds: 90,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
    ...changes,
  };
}

const SQUAT_ROW = row("a-squat", "squat", {
  startSets: [
    {
      id: "a-squat-warm-up",
      kind: "warm-up",
      start: { reps: { min: 10, max: 10 }, rir: 2 },
    },
    ...workingSets("a-squat", 2),
  ],
  substitutions: ["goblet", "press"],
});

function fullBodyA(rows: ExerciseRow[] = [SQUAT_ROW]): Session {
  return {
    id: "block-1-a",
    originId: "block-1-a",
    name: "Full Body A",
    warmUp: {
      items: [
        {
          id: "w-1",
          exerciseId: "cat-cow",
          sets: 1,
          reps: { min: 10, max: 10 },
        },
      ],
    },
    coolDown: {
      enabled: true,
      items: [{ id: "c-1", exerciseId: "stretch", seconds: 30 }],
    },
    rows,
  };
}

const FULL_BODY_B: Session = {
  id: "block-1-b",
  originId: "block-1-b",
  name: "Full Body B",
  warmUp: { items: [] },
  coolDown: { enabled: false, items: [] },
  rows: [row("b-squat", "squat")],
};

const INTERVALS: CardioSession = {
  id: "block-1-walk",
  originId: "block-1-walk",
  name: "Walk and intervals",
  segments: [
    {
      id: "steady",
      kind: "steady",
      exerciseId: "walk",
      minutes: 10,
      intensity: "easy",
    },
    {
      id: "rounds",
      kind: "rounds",
      items: [
        { id: "bike-sprint", exerciseId: "bike", workSeconds: 30 },
        { id: "walk-easy", exerciseId: "walk", workSeconds: 60 },
      ],
      easySeconds: 0,
      restBetweenRoundsSeconds: 0,
      rounds: 8,
      intensity: "hard",
    },
  ],
};

type FoundationChanges = {
  rows?: ExerciseRow[];
  calibrationWeek?: boolean;
  library?: LibraryExercise[];
};

function readingWith({
  rows,
  calibrationWeek = false,
  library = LIBRARY,
}: FoundationChanges = {}): DocumentReading {
  const { plan, reading } = examplePublishedPage({
    foundation: {
      calibrationWeek,
      sessions: [fullBodyA(rows), FULL_BODY_B],
      cardioSessions: [INTERVALS],
    },
  });

  return documentReadingOf(
    {
      plan,
      reading: { ...reading, libraryExercises: library },
      changeNote: "",
      clientName: "Ana Pop",
      clientFirstName: "Ana",
      appAddress: "https://evoa.example/eli-coach-platform",
    },
    TIME_ZONE,
  );
}

function trainingDayOf(
  reading: DocumentReading,
  weekOfPlan: number,
  weekday: Weekday,
) {
  const week = weekViewAt(reading, weekOfPlan);
  const day = trainingDays(week).find(
    (candidate) => candidate.weekday === weekday,
  );
  if (!day) throw new Error(`no page on ${weekday}`);

  return { week, day };
}

function strengthDayOf(reading: DocumentReading, weekOfPlan: number) {
  const { week, day } = trainingDayOf(reading, weekOfPlan, "mon");
  if (isCardioDay(day)) throw new Error("Monday is not a strength day");

  return { week, day: day as SessionDay };
}

function cardioDayOf(reading: DocumentReading) {
  const { week, day } = trainingDayOf(reading, 1, "wed");
  if (!isCardioDay(day)) throw new Error("Wednesday is not a cardio day");

  return { week, day: day as CardioDay };
}

function renderWithLinks(ui: ReactNode, hrefOf: ExerciseHrefOf = clientsHref) {
  return render(
    <ExerciseLinksProvider hrefOf={hrefOf}>{ui}</ExerciseLinksProvider>,
  );
}

function renderStrengthDay(
  reading: DocumentReading,
  hrefOf: ExerciseHrefOf = clientsHref,
) {
  const { week, day } = strengthDayOf(reading, 1);

  return renderWithLinks(
    <StrengthDayPage
      day={day}
      reading={reading}
      sameSetsAs={null}
      week={week}
    />,
    hrefOf,
  );
}

function renderCardioDay(
  reading: DocumentReading,
  hrefOf: ExerciseHrefOf = clientsHref,
) {
  const { week, day } = cardioDayOf(reading);

  return renderWithLinks(
    <CardioDayPage day={day} reading={reading} week={week} />,
    hrefOf,
  );
}

function dayPage(name: string): HTMLElement {
  return screen.getByRole("article", { name: new RegExp(`^${name} `) });
}

function dayTable(): HTMLElement {
  return screen.getByRole("table", { name: /: sets and your log$/ });
}

/** jsdom joins the inline parts of a header's name with no space between them. */
function exerciseHeader(label: string, name: string): HTMLElement {
  return within(dayTable()).getByRole("rowheader", {
    name: new RegExp(`^${label}\\s?${name}`),
  });
}

function archived(id: string): LibraryExercise[] {
  return LIBRARY.map((candidate) =>
    candidate.id === id ? { ...candidate, archived: true } : candidate,
  );
}

afterEach(cleanup);

describe("strength days", () => {
  it("heads a day page with its date and session alone, leaving week, block and length to the week overview", () => {
    // arrange
    const reading = readingWith();

    // act
    renderStrengthDay(reading);

    // assert
    const page = dayPage("Monday 7 December");
    expect(page).toHaveAttribute("id", "week-1-mon");
    expect(page).toHaveClass("print:break-before-page");
    const head = within(page).getByRole("banner");
    expect(within(head).getByRole("heading", { level: 4 })).toHaveTextContent(
      "Full Body A",
    );
    expect(within(head).getByText("Monday 7 December")).toBeInTheDocument();
    expect(head).not.toHaveTextContent(/Week 1|Foundation|min|today/i);
  });

  it("logs every set, warm-up sets included, in one table under the set heads", () => {
    // arrange
    const reading = readingWith();

    // act
    renderStrengthDay(reading);

    // assert
    const table = dayTable();
    expect(table).toHaveAccessibleName("Full Body A: sets and your log");
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((head) => head.textContent),
    ).toEqual(["Set", "Reps", "RIR"]);
    const [, ...body] = within(table).getAllByRole("row");
    expect(body).toHaveLength(SQUAT_ROW.startSets.length + 1);
    expect(
      within(table).getByRole("rowheader", {
        name: /^Barbell Back Squat,\s?Warm-up set 1$/,
      }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("rowheader", {
        name: /^Barbell Back Squat,\s?Set 1$/,
      }),
    ).toBeInTheDocument();
  });

  it("heads the log Your log · weight × reps, or Your log · finding your weights in a calibration week, hidden from screen readers", () => {
    // arrange
    const reading = readingWith();
    const calibrating = readingWith({ calibrationWeek: true });

    // act
    const { unmount } = renderStrengthDay(reading);

    // assert
    const head = screen.getByText("Your log · weight × reps");
    expect(head.closest("[aria-hidden='true']")).not.toBeNull();

    // act
    unmount();
    renderStrengthDay(calibrating);

    // assert
    const calibrationHead = screen.getByText("Your log · finding your weights");
    expect(calibrationHead.closest("[aria-hidden='true']")).not.toBeNull();
  });

  it("shows Same sets as with a link to the earliest such day beside its full table, the one for a phone and the other for print and wider screens", () => {
    // arrange
    const reading = readingWith({
      rows: [
        {
          ...SQUAT_ROW,
          progression: { kind: "custom", text: "Same targets every week." },
        },
      ],
    });
    const first = strengthDayOf(reading, 1);
    const later = strengthDayOf(reading, 2);
    const sameSetsAs = samePrintedDay([first.week], later);

    // act
    renderWithLinks(
      <StrengthDayPage
        day={later.day}
        reading={reading}
        sameSetsAs={sameSetsAs}
        week={later.week}
      />,
    );

    // assert
    const page = dayPage("Monday 14 December");
    const line = within(page).getByText(/^Same sets as/);
    expect(line).toHaveTextContent("Same sets as Monday 7 December.");
    expect(line).toHaveClass("sheet:hidden");
    expect(
      within(line).getByRole("link", { name: "Monday 7 December" }),
    ).toHaveAttribute("href", "#week-1-mon");
    const table = within(page).getByRole("table", {
      name: "Full Body A: sets and your log",
    });
    expect(table.parentElement).toHaveClass("phone:hidden");
  });

  it("prints a later week at its own targets in full, with no pointer back to the first week", () => {
    // arrange
    const reading = readingWith();
    const first = strengthDayOf(reading, 1);
    const later = strengthDayOf(reading, 2);
    const sameSetsAs = samePrintedDay([first.week], later);

    // act
    renderWithLinks(
      <StrengthDayPage
        day={later.day}
        reading={reading}
        sameSetsAs={sameSetsAs}
        week={later.week}
      />,
    );

    // assert
    expect(screen.queryByText(/^Same sets as/)).not.toBeInTheDocument();
    expect(dayTable().parentElement).not.toHaveClass("phone:hidden");
  });

  it("names the exercise, its rest and every swap as a link on its note line, with no swaps section", () => {
    // arrange
    const reading = readingWith();

    // act
    renderStrengthDay(reading);

    // assert
    const header = exerciseHeader("A", "Barbell Back Squat");
    expect(header).toHaveTextContent(
      "Rest 1:30 · Swaps: Goblet Squat, Leg Press",
    );
    for (const [name, id] of [
      ["Goblet Squat", "goblet"],
      ["Leg Press", "press"],
    ]) {
      expect(within(header).getByRole("link", { name })).toHaveAttribute(
        "href",
        `${VIEWER_ADDRESS}/${id}`,
      );
    }
    expect(
      screen.queryByRole("heading", { name: "Swaps" }),
    ).not.toBeInTheDocument();
  });

  it("grows the target of the exercise name in its heading upward only, leaving the swap links at the height of their line", () => {
    // arrange
    const reading = readingWith();

    // act
    renderStrengthDay(reading);

    // assert
    const header = exerciseHeader("A", "Barbell Back Squat");
    expect(
      within(header).getByRole("link", { name: "Barbell Back Squat" }),
    ).toHaveClass("hit-area-above");
    for (const name of ["Goblet Squat", "Leg Press"]) {
      const swap = within(header).getByRole("link", { name });
      expect(swap).not.toHaveClass("hit-area-above");
      expect(swap).not.toHaveClass("hit-area");
    }
  });

  it("keeps an archived swap on the note line, linked like the others", () => {
    // arrange
    const reading = readingWith({ library: archived("goblet") });

    // act
    renderStrengthDay(reading);

    // assert
    const header = exerciseHeader("A", "Barbell Back Squat");
    const swaps = within(header)
      .getAllByRole("link")
      .filter((link) => link.textContent !== "Barbell Back Squat");
    expect(swaps.map((link) => link.textContent)).toEqual([
      "Goblet Squat",
      "Leg Press",
    ]);
    expect(swaps[0]).toHaveAttribute("href", `${VIEWER_ADDRESS}/goblet`);
  });

  it("links every exercise name through the viewer's address: session, swap, warm-up, cool-down and cardio segment", () => {
    // arrange
    const reading = readingWith();

    // act
    renderStrengthDay(reading);
    renderCardioDay(reading);

    // assert
    expect(
      screen.getByRole("link", { name: "Barbell Back Squat" }),
    ).toHaveAttribute("href", "https://app.example/client/exercises/squat");
    expect(screen.getByRole("link", { name: "Leg Press" })).toHaveAttribute(
      "href",
      `${VIEWER_ADDRESS}/press`,
    );
    const warmUp = screen
      .getByRole("heading", { level: 5, name: "Warm-up" })
      .closest("section");
    const coolDown = screen
      .getByRole("heading", { level: 5, name: "Cool-down" })
      .closest("section");
    if (!warmUp || !coolDown) throw new Error("bands missing");
    expect(
      within(warmUp).getByRole("link", { name: "Cat-Cow" }),
    ).toHaveAttribute("href", `${VIEWER_ADDRESS}/cat-cow`);
    expect(
      within(coolDown).getByRole("link", { name: "Hamstring Stretch" }),
    ).toHaveAttribute("href", `${VIEWER_ADDRESS}/stretch`);
    expect(
      within(dayPage("Wednesday 9 December")).getByRole("link", {
        name: "Treadmill Walk",
      }),
    ).toHaveAttribute("href", `${VIEWER_ADDRESS}/walk`);
  });

  it("makes a name plain text where the viewer has no page for it, in its neighbours' type", () => {
    // arrange
    const reading = readingWith();

    // act
    renderStrengthDay(reading, () => null);

    // assert
    const page = dayPage("Monday 7 December");
    expect(within(page).queryAllByRole("link")).toHaveLength(0);
    const name = within(exerciseHeader("A", "Barbell Back Squat")).getByText(
      "Barbell Back Squat",
    );
    expect(name).toHaveClass(...DOCUMENT_TERM_CLASS.split(" "));
    expect(within(page).getByText("Goblet Squat")).toBeInTheDocument();
  });

  it("makes every name plain text outside a provider", () => {
    // arrange
    const reading = readingWith();
    const { week, day } = strengthDayOf(reading, 1);

    // act
    render(
      <StrengthDayPage
        day={day}
        reading={reading}
        sameSetsAs={null}
        week={week}
      />,
    );

    // assert
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(screen.getAllByText("Barbell Back Squat").length).toBeGreaterThan(0);
  });

  it("names an exercise the library no longer returns as the reading view does, as plain text", () => {
    // arrange
    const reading = readingWith({
      library: LIBRARY.filter((candidate) => candidate.id !== "squat"),
    });

    // act
    renderStrengthDay(reading);

    // assert
    const header = exerciseHeader("A", "Exercise removed");
    expect(
      within(header).queryByRole("link", { name: "Exercise removed" }),
    ).not.toBeInTheDocument();
    expect(within(header).getByText("Exercise removed").tagName).toBe("SPAN");
  });

  it("never says archived, for an archived exercise or an archived swap", () => {
    // arrange
    const library = archived("squat").map((candidate) =>
      candidate.id === "goblet" ? { ...candidate, archived: true } : candidate,
    );
    const reading = readingWith({ library });

    // act
    renderStrengthDay(reading);

    // assert
    const page = dayPage("Monday 7 December");
    expect(
      within(page).getByRole("link", { name: "Barbell Back Squat" }),
    ).toBeInTheDocument();
    expect(within(page).queryByText(/archived/i)).toBeNull();
  });

  it("prints a superset rest once, on its eyebrow line, and leaves it off the exercises", () => {
    // arrange
    const reading = readingWith({
      rows: [
        row("c-row", "row", {
          slot: "C",
          supersetGroup: "g",
          restSeconds: 120,
        }),
        row("c-bench", "bench", { slot: "C", supersetGroup: "g" }),
      ],
    });

    // act
    renderStrengthDay(reading);

    // assert
    const table = dayTable();
    expect(within(table).getByText("Superset")).toBeInTheDocument();
    expect(
      within(table).getByText("Rest 1:30").parentElement,
    ).toHaveTextContent("Alternate C1 and C2. Rest 1:30 after C2.");
    for (const [label, name] of [
      ["C1", "Seated Cable Row"],
      ["C2", "Dumbbell Bench Press"],
    ]) {
      expect(exerciseHeader(label, name)).not.toHaveTextContent(/Rest/);
    }
  });

  it("shows a weight column only when a set prescribes one, with warm-up sets lighter and an empty weight where none is suggested", () => {
    // arrange
    const reading = readingWith({
      rows: [
        row("a-squat", "squat", {
          startSets: [
            {
              id: "warm-up",
              kind: "warm-up",
              start: { reps: { min: 10, max: 10 }, rir: 2 },
            },
            {
              id: "top",
              kind: "working",
              start: { reps: { min: 5, max: 5 }, rir: 2, weightKg: 60 },
            },
            {
              id: "steady",
              kind: "working",
              start: { reps: { min: 8, max: 10 }, rir: 2 },
            },
          ],
        }),
      ],
    });

    // act
    renderStrengthDay(reading);

    // assert
    const table = dayTable();
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((head) => head.textContent),
    ).toEqual(["Set", "Reps", "RIR", "Weight"]);
    const [, , ...sets] = within(table).getAllByRole("row");
    expect(
      sets.map((set) =>
        within(set)
          .getAllByRole("cell")
          .map((cell) => cell.textContent),
      ),
    ).toEqual([
      ["10, warm-up", "–none", "lighter"],
      ["5", "2", "60 kg"],
      ["8–10", "2", ""],
    ]);
  });

  it("prints a per-side or timed exercise's unit after the reps of every set rather than on its note line", () => {
    // arrange
    const reading = readingWith({
      rows: [
        row("a-split", "split-squat"),
        row("b-plank", "plank", { slot: "B" }),
      ],
    });

    // act
    renderStrengthDay(reading);

    // assert
    expect(exerciseHeader("A", "Bulgarian Split Squat")).not.toHaveTextContent(
      /per side/i,
    );
    const perSideSets = within(dayTable()).getAllByRole("rowheader", {
      name: /^Bulgarian Split Squat,\s?Set/,
    });
    expect(
      perSideSets.map((set) => set.nextElementSibling?.textContent),
    ).toEqual(["8–10per side", "8–10per side"]);
    const [timedSet] = within(dayTable()).getAllByRole("rowheader", {
      name: /^Plank,\s?Set/,
    });
    expect(timedSet.nextElementSibling).toHaveTextContent(/^\d+(–\d+)?s$/);
  });

  it("bands the warm-up and, when it is on, the cool-down, each exercise with its amount", () => {
    // arrange
    const reading = readingWith();

    // act
    renderStrengthDay(reading);

    // assert
    const page = dayPage("Monday 7 December");
    const warmUp = within(page)
      .getByRole("heading", { level: 5, name: "Warm-up" })
      .closest("section");
    const coolDown = within(page)
      .getByRole("heading", { level: 5, name: "Cool-down" })
      .closest("section");
    if (!warmUp || !coolDown) throw new Error("bands missing");
    expect(within(warmUp).getByRole("listitem")).toHaveTextContent(
      "Cat-Cow1 × 10",
    );
    expect(within(coolDown).getByRole("listitem")).toHaveTextContent(
      "Hamstring Stretch30 s",
    );
  });

  it("prints the cues the coach wrote for her and a custom progression under the exercise, never the library description", () => {
    // arrange
    const reading = readingWith({
      rows: [
        {
          ...SQUAT_ROW,
          cues: "Brace first",
          touched: ["cues"],
          progression: { kind: "custom", text: "Add 2 kg weekly" },
        },
        row("b-row", "row", { slot: "B", cues: "Library description" }),
      ],
    });

    // act
    renderStrengthDay(reading);

    // assert
    const table = dayTable();
    expect(table).toHaveTextContent("Brace first");
    expect(table).toHaveTextContent("How to progress. Add 2 kg weekly");
    expect(table).not.toHaveTextContent("Library description");
  });
});

describe("cardio days", () => {
  it("gives a cardio day its segments, linking an exercise once", () => {
    // arrange
    const reading = readingWith();

    // act
    renderCardioDay(reading);

    // assert
    const page = dayPage("Wednesday 9 December");
    expect(page).toHaveClass("print:break-before-page");
    expect(within(page).getByRole("heading", { level: 4 })).toHaveTextContent(
      "Walk and intervals",
    );
    expect(within(page).getAllByRole("heading", { level: 5 })).toHaveLength(2);
    expect(
      within(page).getAllByRole("link", { name: "Treadmill Walk" }),
    ).toHaveLength(1);
    expect(
      within(page).getByRole("link", { name: "Assault Bike" }),
    ).toHaveAttribute("href", `${VIEWER_ADDRESS}/bike`);
    expect(
      within(page).getByRole("table", { name: /^Segment 2, Intervals/ }),
    ).toHaveTextContent("8 rounds");
    expect(within(page).getByRole("banner")).not.toHaveTextContent(/min/);
  });

  it("gives a cardio day a Done tick, Minutes done and How did it feel?", () => {
    // arrange
    const reading = readingWith();

    // act
    renderCardioDay(reading);

    // assert
    const page = dayPage("Wednesday 9 December");
    for (const label of ["Done", "Minutes done", "How did it feel?"]) {
      expect(
        within(page).getByText(label).closest("[aria-hidden='true']"),
      ).not.toBeNull();
    }
  });
});
