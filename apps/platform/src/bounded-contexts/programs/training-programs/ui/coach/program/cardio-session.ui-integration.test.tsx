// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  PROGRAM_BUILDER_ROUTE_SEGMENT,
  programBuilderPath,
  programDraftSavePath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { ProgramDraftView } from "~/bounded-contexts/programs/training-programs/public/program-draft";
import {
  BlockFilling,
  ProgramSuggestions,
  type Block,
  type BlockSetup,
  type CardioSegment,
  type CardioSession,
  type LibraryExercise,
  type ProgramContent,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { Toaster } from "~/shared/design-system/toast";
import {
  dragOnto,
  gripOf,
  stopPointingAt,
} from "~test-support/program-session-harness";

import ProgramBuilderRoute from "~/surfaces/coach-portal/pages/client-program-builder/client-program-builder";

type User = ReturnType<typeof userEvent.setup>;

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const SAVE_DELAY_MS = 800;
const OPENED_AT = "2026-11-23T09:00:00.000Z";
const FIRST_SAVE_AT = "2026-11-23T09:01:00.000Z";

const BLOCK_SETUP: BlockSetup = {
  splitShape: "full-body",
  trainingDays: 3,
  sessionMinutes: 60,
  dailySteps: 6000,
  language: "en",
};

const CARDIO_EXERCISE: LibraryExercise = {
  id: "treadmill-walk",
  name: "Treadmill walk",
  type: "cardio",
  unit: "time",
  perSide: false,
  pattern: null,
  role: null,
  primaryMuscles: [],
  secondaryMuscles: [],
  equipment: [],
  tags: [],
  cues: "Walk briskly",
  videoPath: null,
  archived: false,
};

const TREADMILL_WALK = CARDIO_EXERCISE;

const ROWING_MACHINE: LibraryExercise = {
  ...CARDIO_EXERCISE,
  id: "rowing-machine",
  name: "Rowing machine",
};

const BURPEE: LibraryExercise = {
  ...CARDIO_EXERCISE,
  id: "burpee",
  name: "Burpee",
  type: "resistance",
  unit: "reps",
  tags: ["Conditioning"],
};

const BARBELL_SQUAT: LibraryExercise = {
  ...CARDIO_EXERCISE,
  id: "barbell-squat",
  name: "Barbell Back Squat",
  type: "resistance",
  unit: "reps",
  pattern: "squat",
  role: "main-compound",
};

const OLD_BIKE: LibraryExercise = {
  ...CARDIO_EXERCISE,
  id: "old-bike",
  name: "Old bike",
  archived: true,
};

const LIBRARY = [
  TREADMILL_WALK,
  ROWING_MACHINE,
  BURPEE,
  BARBELL_SQUAT,
  OLD_BIKE,
];

type SaveRequestBody = {
  updatedAt: string;
  content: { plan: { blocks: Block[] } };
};

let nextId = 0;

function cardio(name: string, segments: CardioSegment[]): CardioSession {
  nextId += 1;
  const id = `cardio-${nextId}`;

  return { id, originId: id, name, segments };
}

function steady(
  minutes: number,
  exerciseId = TREADMILL_WALK.id,
): CardioSegment {
  nextId += 1;

  return {
    id: `steady-${nextId}`,
    kind: "steady",
    exerciseId,
    minutes,
    intensity: "moderate",
  };
}

function rounds(exerciseIds: readonly string[]): CardioSegment {
  nextId += 1;

  return {
    id: `rounds-${nextId}`,
    kind: "rounds",
    items: exerciseIds.map((exerciseId, index) => ({
      id: `item-${nextId}-${index}`,
      exerciseId,
      reps: 12,
    })),
    easySeconds: 0,
    restBetweenRoundsSeconds: 60,
    rounds: 3,
    intensity: "hard",
  };
}

type Week = { saturday: CardioSession; tuesday?: CardioSession };

/** Block 1's week: its three sessions on Monday, Wednesday and Friday, and the given cardio days. */
function contentWith({ saturday, tuesday }: Week): ProgramContent {
  let next = 0;
  const content = new ProgramSuggestions({
    libraryExercises: LIBRARY,
    newId: () => `id-${(next += 1)}`,
  }).initialContent({ ...BLOCK_SETUP, level: "beginner" });
  const [first, ...rest] = content.plan.blocks;
  const [a, b, c] = first.sessions;
  const block: Block = {
    ...first,
    cardioSessions: tuesday ? [tuesday, saturday] : [saturday],
    calendar: {
      mon: { kind: "session", sessionId: a.id },
      tue: tuesday
        ? { kind: "cardio", cardioId: tuesday.id }
        : { kind: "rest" },
      wed: { kind: "session", sessionId: b.id },
      thu: { kind: "rest" },
      fri: { kind: "session", sessionId: c.id },
      sat: { kind: "cardio", cardioId: saturday.id },
      sun: { kind: "rest" },
    },
  };

  return { ...content, plan: { blocks: [block, ...rest] } };
}

function draftView(content: ProgramContent): ProgramDraftView {
  return {
    state: "draft",
    client: {
      clientId: CLIENT_ID,
      firstName: "Jane",
      lastName: "Doe",
      gender: "female",
    },
    coachingEnded: false,
    level: "beginner",
    language: "en",
    versionNumber: 1,
    content,
    guideTexts: {},
    changeNote: "",
    updatedAt: OPENED_AT,
    startingBlockSetup: BLOCK_SETUP,
    libraryExercises: LIBRARY,
    clientProfile: null,
    nutritionFacts: {
      ageYears: 34,
      weightKg: null,
      weightRecordedAt: null,
      heightCm: null,
      activityLevel: null,
      healthFlags: {
        chronicCondition: false,
        chronicMedication: false,
        pregnant: false,
        postpartum: false,
        breastfeeding: false,
      },
      mealHabits: null,
    },
    ownFormulas: [],
    clientAllergens: { status: "not-asked" },
    foodAllergens: {},
    nutritionLibrary: { foods: [], recipes: [], mealTimeTags: [] },
    cycle: {
      cycleMode: null,
      lastPeriodStart: null,
      cycleLengthDays: null,
      today: "2026-11-22",
    },
    libraryEquipment: [],
    now: OPENED_AT,
    publishOpensAt: null,
    dayOne: null,
    publishedPlan: null,
  };
}

const server = setupServer();
const saveRequests: SaveRequestBody[] = [];

function answerSaves(answer: () => Response) {
  server.use(
    http.put(`*${programDraftSavePath(CLIENT_ID)}`, async ({ request }) => {
      saveRequests.push((await request.json()) as SaveRequestBody);

      return answer();
    }),
  );
}

function savedAt(updatedAt: string) {
  return () => HttpResponse.json({ status: "saved", updatedAt });
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => {};
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("min-width"),
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      disconnect() {}
      observe() {}
      unobserve() {}
    },
  );
});

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  nextId = 0;
  saveRequests.length = 0;
  answerSaves(savedAt(FIRST_SAVE_AT));
});

afterEach(() => {
  stopPointingAt();
  cleanup();
  server.resetHandlers();
  vi.useRealTimers();
});

afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

async function renderBuilder(week: Week): Promise<User> {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const view = draftView(contentWith(week));
  const router = createMemoryRouter(
    [
      {
        Component: ProgramBuilderRoute,
        loader: () => view,
        path: `/coach/${PROGRAM_BUILDER_ROUTE_SEGMENT}`,
      },
    ],
    { initialEntries: [programBuilderPath(CLIENT_ID)] },
  );
  render(
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>,
  );
  await screen.findAllByRole("heading", { level: 1 });
  await user.click(
    within(
      screen.getByRole("navigation", { name: "Program sections" }),
    ).getByRole("button", { name: /^1\s?Foundation/ }),
  );
  await screen.findByRole("heading", {
    level: 1,
    name: "Block 1 · Foundation",
  });

  return user;
}

/** Opens the block with the given Saturday, then that Saturday's cardio session from its day card. */
async function openSaturday(week: Week): Promise<User> {
  const user = await renderBuilder(week);
  await user.click(
    within(dayCard("Saturday")).getByRole("button", {
      name: new RegExp(`^${week.saturday.name}`),
    }),
  );

  return user;
}

function dayCard(weekday: string): HTMLElement {
  const card = within(screen.getByRole("region", { name: "Week" }))
    .getAllByRole("listitem")
    .find((item) =>
      within(item).queryByRole("button", { name: `${weekday} options` }),
    );
  if (!card) throw new Error(`No day card for ${weekday}`);

  return card;
}

function session(name: string): HTMLElement {
  return screen.getByRole("article", { name });
}

function segmentList(name: string): HTMLElement {
  return within(session(name)).getByRole("list", { name: "Segments" });
}

function segments(name: string): HTMLElement[] {
  return within(segmentList(name)).getAllByRole("article");
}

function segmentKinds(name: string): string[] {
  return segments(name).map(
    (segment) =>
      within(segment).getAllByText(/^(Steady|Intervals)$/)[0].textContent ?? "",
  );
}

function libraryPane(): HTMLElement {
  return screen.getByRole("complementary", { name: "Exercise library" });
}

async function chooseFromMenu(user: User, trigger: string, item: string) {
  await user.click(screen.getByRole("button", { name: trigger }));
  await user.click(await screen.findByRole("menuitem", { name: item }));
}

async function chooseByKeyboard(user: User, trigger: string, item: string) {
  screen.getByRole("button", { name: trigger }).focus();
  await user.keyboard("{Enter}");
  const entry = await screen.findByRole("menuitem", { name: item });
  entry.focus();
  await user.keyboard("{Enter}");
}

/** The confirmation once it holds focus, which is when it takes a click. */
async function confirmation(name: string): Promise<HTMLElement> {
  const dialog = await screen.findByRole("alertdialog", { name });
  await waitFor(() =>
    expect(dialog).toContainElement(document.activeElement as HTMLElement),
  );

  return dialog;
}

async function retype(user: User, field: HTMLElement, text: string) {
  await user.clear(field);
  if (text !== "") await user.type(field, text);
  await user.tab();
}

async function advance(milliseconds: number) {
  await act(() => vi.advanceTimersByTimeAsync(milliseconds));
}

function savedCardio(request: SaveRequestBody): CardioSession[] {
  return request.content.plan.blocks[0].cardioSessions;
}

describe("opening a cardio day", () => {
  it("opens the day's cardio session below the week from its card, closing the session that was open", async () => {
    // arrange, act
    await openSaturday({ saturday: cardio("Cardio", []) });

    // assert
    const opened = session("Cardio");
    expect(
      within(opened).getByText("Cardio", { selector: "span" }),
    ).toBeInTheDocument();
    expect(
      within(opened).getByRole("textbox", { name: "Session name" }),
    ).toHaveValue("Cardio");
    expect(
      within(opened).getByRole("button", { name: "Cardio actions" }),
    ).toBeInTheDocument();
    expect(within(opened).queryByText(/^\d+ min$/)).not.toBeInTheDocument();
    expect(within(opened).getByText("Start from")).toBeInTheDocument();
    expect(
      within(session("Full Body A")).queryByRole("textbox", {
        name: "Session name",
      }),
    ).not.toBeInTheDocument();
  });

  it("reads a closed cardio session by its length, or says it has no segments", async () => {
    // arrange, act
    await renderBuilder({
      tuesday: cardio("Easy cardio", [steady(30)]),
      saturday: cardio("Cardio", []),
    });

    // assert
    expect(session("Easy cardio")).toHaveTextContent("Cardio · 30 min");
    expect(session("Cardio")).toHaveTextContent("Cardio · no segments");
  });

  it("shows the open session's estimated length once it has a segment", async () => {
    // arrange, act
    await openSaturday({ saturday: cardio("Moderate cardio", [steady(25)]) });

    // assert
    expect(
      within(session("Moderate cardio")).getByText("25 min"),
    ).toBeInTheDocument();
  });

  it("renames the session as she types, on the session and on the day's card, and Rename selects the name", async () => {
    // arrange
    const user = await openSaturday({ saturday: cardio("Cardio", []) });
    const name = screen.getByRole("textbox", { name: "Session name" });

    // act
    await user.clear(name);
    await user.type(name, "Bike day");

    // assert
    expect(session("Bike day")).toBeInTheDocument();
    expect(
      within(dayCard("Saturday")).getByText("Bike day"),
    ).toBeInTheDocument();

    // act
    await chooseFromMenu(user, "Bike day actions", "Rename");

    // assert
    const renamed = screen.getByRole("textbox", { name: "Session name" });
    await waitFor(() => expect(renamed).toHaveFocus());
    expect(renamed).toHaveProperty("selectionStart", 0);
    expect(renamed).toHaveProperty("selectionEnd", "Bike day".length);
  });
});

describe("clearing a cardio session", () => {
  it("asks first, naming its segments, and changes nothing when she cancels", async () => {
    // arrange
    const user = await openSaturday({
      saturday: cardio("Easy cardio", [steady(30)]),
    });

    // act
    await chooseFromMenu(user, "Easy cardio actions", "Clear segments");

    // assert
    const dialog = await confirmation("Clear Easy cardio?");
    expect(
      within(dialog)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Easy cardio · 1 segment"]);

    // act
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    // assert
    expect(segmentKinds("Easy cardio")).toEqual(["Steady"]);
  });

  it("removes every segment once she confirms, keeping the name, offering the presets again and saying so", async () => {
    // arrange
    const user = await openSaturday({
      saturday: cardio("Easy cardio", [steady(30)]),
    });
    await chooseFromMenu(user, "Easy cardio actions", "Clear segments");
    const dialog = await confirmation("Clear Easy cardio?");

    // act
    await user.click(
      within(dialog).getByRole("button", { name: "Clear segments" }),
    );

    // assert
    expect(
      within(session("Easy cardio")).getByText("Start from"),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Session name" })).toHaveValue(
      "Easy cardio",
    );
    expect(await screen.findByText("Easy cardio cleared")).toBeInTheDocument();
  });

  it("holds Clear segments back while there is no segment", async () => {
    // arrange
    const user = await openSaturday({ saturday: cardio("Cardio", []) });

    // act
    await user.click(screen.getByRole("button", { name: "Cardio actions" }));

    // assert
    expect(
      await screen.findByRole("menuitem", { name: "Clear segments" }),
    ).toHaveAttribute("data-disabled");
  });
});

describe("starting from a preset", () => {
  it("offers the four presets in order under Start from, and no longer once a segment exists", async () => {
    // arrange
    const user = await openSaturday({ saturday: cardio("Cardio", []) });
    const presets = within(session("Cardio")).getByRole("group", {
      name: "Start from",
    });

    // assert
    expect(
      within(presets)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Easy cardio", "Moderate cardio", "Intervals", "Finisher"]);

    // act
    await user.click(
      within(presets).getByRole("button", { name: "Easy cardio" }),
    );

    // assert
    expect(
      screen.queryByRole("group", { name: "Start from" }),
    ).not.toBeInTheDocument();
  });

  it.each([
    ["Easy cardio", ["Steady"], "30 min"],
    ["Moderate cardio", ["Steady"], "25 min"],
    ["Intervals", ["Steady", "Intervals", "Steady"], "26 min"],
  ])(
    "builds %s with its segments, its name and its length",
    async (preset, kinds, length) => {
      // arrange
      const user = await openSaturday({ saturday: cardio("Cardio", []) });

      // act
      await user.click(screen.getByRole("button", { name: preset }));

      // assert
      expect(screen.getByRole("textbox", { name: "Session name" })).toHaveValue(
        preset,
      );
      expect(segmentKinds(preset)).toEqual(kinds);
      expect(
        within(session(preset)).getByText(length, { selector: "p" }),
      ).toBeInTheDocument();
      expect(within(dayCard("Saturday")).getByText(preset)).toBeInTheDocument();
    },
  );

  it("names the steady exercise in each steady segment and her first cardio exercise in the intervals", async () => {
    // arrange
    const user = await openSaturday({ saturday: cardio("Cardio", []) });

    // act
    await user.click(screen.getByRole("button", { name: "Intervals" }));

    // assert
    const [warmUp, intervals] = segments("Intervals");
    expect(
      within(warmUp).getByRole("button", { name: "Treadmill walk" }),
    ).toBeInTheDocument();
    expect(intervals).toHaveTextContent("8 rounds · 16 min");
    expect(
      within(
        within(intervals).getByRole("list", { name: "Interval exercises" }),
      ).getByRole("button", { name: "Treadmill walk" }),
    ).toBeInTheDocument();
    expect(intervals).toHaveTextContent("then1:30 easy");
  });

  it("builds the finisher on her Conditioning exercises", async () => {
    // arrange
    const user = await openSaturday({ saturday: cardio("Cardio", []) });

    // act
    await user.click(screen.getByRole("button", { name: "Finisher" }));

    // assert
    const [finisher] = segments("Finisher");
    expect(segmentKinds("Finisher")).toEqual(["Intervals"]);
    expect(finisher).toHaveTextContent("3 rounds");
    expect(
      within(within(finisher).getByRole("list", { name: "Interval exercises" }))
        .getAllByRole("listitem")
        .map((item) => within(item).getAllByRole("button")[0].textContent),
    ).toEqual(["Burpee"]);
    expect(
      within(finisher).getByRole("textbox", { name: "Rest between rounds" }),
    ).toHaveValue("1:00");
  });

  it("moves focus to the first added segment's actions and announces the preset by keyboard", async () => {
    // arrange
    const user = await openSaturday({ saturday: cardio("Cardio", []) });
    screen.getByRole("button", { name: "Intervals" }).focus();

    // act
    await user.keyboard("{Enter}");

    // assert
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "1. Steady actions" }),
      ).toHaveFocus(),
    );
    expect(
      await screen.findByText("Intervals added, 3 segments"),
    ).toBeInTheDocument();
  });
});

describe("adding and editing segments", () => {
  it("adds each kind of segment at the end with its starting values, keeping focus on the add control", async () => {
    // arrange
    const user = await openSaturday({ saturday: cardio("Cardio", []) });

    // act
    await chooseByKeyboard(user, "Add segment to Cardio", "Steady");

    // assert
    expect(await screen.findByText("Steady segment added")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Add segment to Cardio" }),
      ).toHaveFocus(),
    );

    // act
    await chooseByKeyboard(user, "Add segment to Cardio", "Intervals");

    // assert
    expect(
      await screen.findByText("Intervals segment added"),
    ).toBeInTheDocument();
    expect(segmentKinds("Cardio")).toEqual(["Steady", "Intervals"]);
    const [added, intervals] = segments("Cardio");
    expect(
      within(added).getByRole("spinbutton", { name: "Minutes" }),
    ).toHaveValue(10);
    expect(
      within(added).getByRole("radio", { name: "Moderate" }),
    ).toBeChecked();
    expect(intervals).toHaveTextContent("3 rounds · 2 min");
    expect(
      within(intervals).getByRole("radio", { name: "Hard" }),
    ).toBeChecked();
    expect(
      within(intervals).getByRole("textbox", { name: "Rest between rounds" }),
    ).toHaveValue("1:00");
    expect(
      within(intervals).queryByRole("textbox", {
        name: "Easy after each exercise",
      }),
    ).not.toBeInTheDocument();
    expect(intervals).toHaveTextContent("No exercises yet");
  });

  it("reads the intervals' length from its exercises, rounds and rest", async () => {
    // arrange
    const user = await openSaturday({
      saturday: cardio("Cardio", [rounds([BURPEE.id])]),
    });
    const [intervals] = segments("Cardio");
    expect(intervals).toHaveTextContent("3 rounds · 4 min");

    // act
    await retype(
      user,
      within(intervals).getByRole("spinbutton", { name: "Rounds" }),
      "5",
    );

    // assert
    expect(segments("Cardio")[0]).toHaveTextContent("5 rounds · 7 min");
    expect(dayCard("Saturday")).toHaveTextContent("7 min");
  });

  it("keeps an intervals exercise's number when it switches between reps and seconds", async () => {
    // arrange
    const user = await openSaturday({
      saturday: cardio("Cardio", [rounds([BURPEE.id])]),
    });

    // act
    await user.click(screen.getByRole("radio", { name: "Sec" }));

    // assert
    expect(
      screen.getByRole("spinbutton", { name: "Burpee seconds" }),
    ).toHaveValue(12);
    expect(
      screen.getByRole("radiogroup", { name: "Burpee measured in" }),
    ).toBeInTheDocument();
  });

  it("follows every intervals exercise with its easy time above zero, and with nothing at zero", async () => {
    // arrange
    const user = await openSaturday({
      saturday: cardio("Cardio", [rounds([BURPEE.id, ROWING_MACHINE.id])]),
    });
    const easy = () =>
      screen.getByRole("textbox", { name: "Easy after each exercise" });

    // act
    await retype(user, easy(), "1:30");

    // assert
    expect(screen.getAllByText("1:30", { exact: false })).not.toHaveLength(0);
    expect(
      within(screen.getByRole("list", { name: "Interval exercises" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent?.includes("then1:30 easy")),
    ).toEqual([true, true]);

    // act
    await retype(user, easy(), "0");

    // assert
    expect(
      within(
        screen.getByRole("list", { name: "Interval exercises" }),
      ).queryByText("then"),
    ).not.toBeInTheDocument();
  });

  it.each(["0", "1.5", "abc"])(
    "keeps the last minutes and says to use a whole number when %s is entered",
    async (typed) => {
      // arrange
      const user = await openSaturday({
        saturday: cardio("Cardio", [steady(25)]),
      });
      const minutes = screen.getByRole("spinbutton", { name: "Minutes" });

      // act
      await user.clear(minutes);
      await user.paste(typed);
      await user.tab();

      // assert
      expect(minutes).toHaveAccessibleDescription("Use a whole number");
      expect(dayCard("Saturday")).toHaveTextContent("25 min");
    },
  );

  it("takes a rest of zero and says to use seconds or m:ss for anything else", async () => {
    // arrange
    const user = await openSaturday({
      saturday: cardio("Cardio", [rounds([BURPEE.id])]),
    });
    const rest = screen.getByRole("textbox", { name: "Rest between rounds" });

    // act
    await retype(user, rest, "soon");

    // assert
    expect(rest).toHaveAccessibleDescription("Use seconds or m:ss like 1:30");
    expect(segments("Cardio")[0]).toHaveTextContent("3 rounds · 4 min");

    // act
    await retype(user, rest, "0");

    // assert
    expect(rest).not.toHaveAccessibleDescription();
    expect(rest).toHaveValue("0 s");
    expect(segments("Cardio")[0]).toHaveTextContent("3 rounds · 2 min");
  });

  it("moves an intervals exercise and removes it, announcing each and keeping focus in the list", async () => {
    // arrange
    const user = await openSaturday({
      saturday: cardio("Cardio", [rounds([BURPEE.id, ROWING_MACHINE.id])]),
    });

    // act
    await chooseFromMenu(user, "Burpee actions", "Move down");

    // assert
    expect(await screen.findByText("Burpee moved down")).toBeInTheDocument();
    expect(
      within(screen.getByRole("list", { name: "Interval exercises" }))
        .getAllByRole("listitem")
        .map((item) => within(item).getAllByRole("button")[0].textContent),
    ).toEqual(["Rowing machine", "Burpee"]);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Burpee actions" }),
      ).toHaveFocus(),
    );

    // act
    await chooseFromMenu(user, "Burpee actions", "Remove");

    // assert
    expect(await screen.findByText("Burpee removed")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Rowing machine actions" }),
      ).toHaveFocus(),
    );

    // act
    await chooseFromMenu(user, "Rowing machine actions", "Remove");

    // assert
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Add exercise to the intervals" }),
      ).toHaveFocus(),
    );
  });

  it("moves and removes segments from their menu, holding the moves at either end, announcing each and keeping focus", async () => {
    // arrange
    const user = await openSaturday({
      saturday: cardio("Cardio", [steady(10), rounds([BURPEE.id])]),
    });

    // act
    await user.click(screen.getByRole("button", { name: "1. Steady actions" }));

    // assert
    expect(
      await screen.findByRole("menuitem", { name: "Move up" }),
    ).toHaveAttribute("data-disabled");

    // act
    await user.click(screen.getByRole("menuitem", { name: "Move down" }));

    // assert
    expect(segmentKinds("Cardio")).toEqual(["Intervals", "Steady"]);
    expect(
      await screen.findByText("Steady segment moved down"),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "2. Steady actions" }),
      ).toHaveFocus(),
    );

    // act
    await chooseFromMenu(user, "1. Intervals actions", "Remove");

    // assert
    expect(
      await screen.findByText("Intervals segment removed"),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "1. Steady actions" }),
      ).toHaveFocus(),
    );

    // act
    await chooseFromMenu(user, "1. Steady actions", "Remove");

    // assert
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Add segment to Cardio" }),
      ).toHaveFocus(),
    );
    expect(
      within(session("Cardio")).getByText("Start from"),
    ).toBeInTheDocument();
  });
});

describe("exercises from the library", () => {
  it("replaces a steady segment's exercise from the library opened on cardio, keeping its minutes and intensity", async () => {
    // arrange
    const user = await openSaturday({
      saturday: cardio("Moderate cardio", [steady(25)]),
    });

    // act
    await user.click(
      screen.getByRole("button", { name: "Replace Treadmill walk" }),
    );

    // assert
    const pane = libraryPane();
    expect(
      within(pane).getByRole("searchbox", { name: "Search exercises" }),
    ).toHaveAccessibleDescription("Adding to Moderate cardio");
    expect(
      within(pane).getByRole("combobox", { name: "Exercise type" }),
    ).toHaveTextContent("Cardio");
    expect(
      within(pane).queryByRole("button", { name: "Add Old bike" }),
    ).not.toBeInTheDocument();

    // act
    await user.click(
      within(pane).getByRole("button", { name: "Add Rowing machine" }),
    );

    // assert
    expect(
      await screen.findByText("Rowing machine added to Moderate cardio"),
    ).toBeInTheDocument();
    const [replaced] = segments("Moderate cardio");
    expect(
      within(replaced).getByRole("button", { name: "Rowing machine" }),
    ).toBeInTheDocument();
    expect(
      within(replaced).getByRole("spinbutton", { name: "Minutes" }),
    ).toHaveValue(25);
    expect(
      within(replaced).getByRole("radio", { name: "Moderate" }),
    ).toBeChecked();
  });

  it("adds an exercise to the intervals from her cardio and Conditioning exercises", async () => {
    // arrange
    const user = await openSaturday({
      saturday: cardio("Cardio", [rounds([])]),
    });

    // act
    await user.click(
      screen.getByRole("button", { name: "Add exercise to the intervals" }),
    );
    await user.click(
      within(libraryPane()).getByRole("button", { name: "Add Burpee" }),
    );

    // assert
    expect(
      await screen.findByText("Burpee added to Cardio · Intervals"),
    ).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Burpee reps" })).toHaveValue(
      12,
    );
    expect(
      screen.getByRole("textbox", { name: "Easy after each exercise" }),
    ).toBeInTheDocument();
  });

  it("adds a steady segment for a cardio exercise picked with the library opened on its own, and refuses a lifting one", async () => {
    // arrange
    const user = await openSaturday({ saturday: cardio("Cardio", []) });
    const pane = libraryPane();
    await user.click(
      within(pane).getByRole("combobox", { name: "Exercise type" }),
    );
    await user.click(await screen.findByRole("option", { name: "Cardio" }));

    // act
    await user.click(
      within(pane).getByRole("button", { name: "Add Rowing machine" }),
    );

    // assert
    expect(segmentKinds("Cardio")).toEqual(["Steady"]);
    const [added] = segments("Cardio");
    expect(
      within(added).getByRole("button", { name: "Rowing machine" }),
    ).toBeInTheDocument();
    expect(
      within(added).getByRole("spinbutton", { name: "Minutes" }),
    ).toHaveValue(10);

    // act
    await user.click(
      within(pane).getByRole("combobox", { name: "Exercise type" }),
    );
    await user.click(await screen.findByRole("option", { name: "Resistance" }));
    await user.click(
      within(pane).getByRole("button", { name: "Add Barbell Back Squat" }),
    );

    // assert
    expect(
      await screen.findByText(
        "Barbell Back Squat not added: a cardio session takes cardio exercises",
      ),
    ).toBeInTheDocument();
    expect(segmentKinds("Cardio")).toEqual(["Steady"]);
  });

  it("refuses an exercise that is not cardio clicked for a steady segment once she switches the type by hand", async () => {
    // arrange
    const user = await openSaturday({
      saturday: cardio("Moderate cardio", [steady(25)]),
    });
    await user.click(
      screen.getByRole("button", { name: "Replace Treadmill walk" }),
    );
    const pane = libraryPane();
    await user.click(
      within(pane).getByRole("combobox", { name: "Exercise type" }),
    );
    await user.click(await screen.findByRole("option", { name: "Resistance" }));

    // act
    await user.click(
      within(pane).getByRole("button", { name: "Add Barbell Back Squat" }),
    );

    // assert
    expect(
      await screen.findByText(
        "Barbell Back Squat not added: a cardio session takes cardio exercises",
      ),
    ).toBeInTheDocument();

    // act
    await user.click(within(pane).getByRole("button", { name: "Add Burpee" }));
    await advance(SAVE_DELAY_MS);

    // assert
    expect(
      await screen.findByText(
        "Burpee not added: a cardio session takes cardio exercises",
      ),
    ).toBeInTheDocument();
    const [kept] = segments("Moderate cardio");
    expect(
      within(kept).getByRole("button", { name: "Treadmill walk" }),
    ).toBeInTheDocument();
    expect(
      within(kept).getByRole("spinbutton", { name: "Minutes" }),
    ).toHaveValue(25);
    expect(saveRequests).toHaveLength(0);
  });

  it("refuses a lifting exercise clicked for the intervals and still takes a Conditioning one", async () => {
    // arrange
    const user = await openSaturday({
      saturday: cardio("Cardio", [rounds([])]),
    });
    await user.click(
      screen.getByRole("button", { name: "Add exercise to the intervals" }),
    );
    const pane = libraryPane();
    await user.click(
      within(pane).getByRole("combobox", { name: "Exercise type" }),
    );
    await user.click(await screen.findByRole("option", { name: "Resistance" }));

    // act
    await user.click(
      within(pane).getByRole("button", { name: "Add Barbell Back Squat" }),
    );

    // assert
    expect(
      await screen.findByText(
        "Barbell Back Squat not added: a cardio session takes cardio exercises",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("spinbutton", { name: "Barbell Back Squat reps" }),
    ).not.toBeInTheDocument();

    // act
    await user.click(within(pane).getByRole("button", { name: "Add Burpee" }));

    // assert
    expect(
      await screen.findByText("Burpee added to Cardio · Intervals"),
    ).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Burpee reps" })).toHaveValue(
      12,
    );
  });

  it("opens a steady segment that already holds an exercise that is not cardio", async () => {
    // arrange
    const saturday = cardio("Cardio", [steady(20, BARBELL_SQUAT.id)]);

    // act
    await openSaturday({ saturday });

    // assert
    const [opened] = segments("Cardio");
    expect(
      within(opened).getByRole("button", { name: "Barbell Back Squat" }),
    ).toBeInTheDocument();
    expect(
      within(opened).getByRole("spinbutton", { name: "Minutes" }),
    ).toHaveValue(20);
  });

  it("opens an exercise's detail from a steady and an intervals segment, and returns focus to the name", async () => {
    // arrange
    const user = await openSaturday({
      saturday: cardio("Cardio", [steady(25), rounds([BURPEE.id])]),
    });
    const [steadySegment, intervals] = segments("Cardio");
    const steadyName = within(steadySegment).getByRole("button", {
      name: "Treadmill walk",
    });

    // act
    await user.click(steadyName);

    // assert
    const steadyDetail = await screen.findByRole("dialog", {
      name: "Treadmill walk",
    });
    expect(steadyDetail).toHaveTextContent("Duration");
    expect(steadyDetail).toHaveTextContent("25 min");
    expect(steadyDetail).toHaveTextContent("Moderate");

    // act
    await user.keyboard("{Escape}");

    // assert
    await waitFor(() => expect(steadyName).toHaveFocus());

    // act
    await user.click(within(intervals).getByRole("button", { name: "Burpee" }));

    // assert
    const roundsDetail = await screen.findByRole("dialog", { name: "Burpee" });
    expect(roundsDetail).toHaveTextContent("Work");
    expect(roundsDetail).toHaveTextContent("12 reps");
    expect(roundsDetail).toHaveTextContent("Rounds");
    expect(roundsDetail).toHaveTextContent("Hard");
  });
});

describe("dragging segments", () => {
  it("moves a segment dragged by its handle onto another segment of its session", async () => {
    // arrange
    const user = await openSaturday({ saturday: cardio("Cardio", []) });
    await user.click(screen.getByRole("button", { name: "Intervals" }));
    const [first, , third] = segments("Intervals");
    await retype(
      user,
      within(third).getByRole("spinbutton", { name: "Minutes" }),
      "7",
    );

    // act
    dragOnto(gripOf(third), first);

    // assert
    await waitFor(() =>
      expect(segmentKinds("Intervals")).toEqual([
        "Steady",
        "Steady",
        "Intervals",
      ]),
    );
    expect(
      within(segments("Intervals")[0]).getByRole("spinbutton", {
        name: "Minutes",
      }),
    ).toHaveValue(7);
  });

  it("leaves the segments in their order when a segment is dropped on itself", async () => {
    // arrange
    const user = await openSaturday({ saturday: cardio("Cardio", []) });
    await user.click(screen.getByRole("button", { name: "Intervals" }));
    await advance(SAVE_DELAY_MS);
    const savesBefore = saveRequests.length;
    const [first] = segments("Intervals");

    // act
    dragOnto(gripOf(first), first);
    await advance(SAVE_DELAY_MS);

    // assert
    expect(segmentKinds("Intervals")).toEqual([
      "Steady",
      "Intervals",
      "Steady",
    ]);
    expect(saveRequests).toHaveLength(savesBefore);
    expect(screen.queryByText(/segment moved/)).not.toBeInTheDocument();
  });

  it("replaces a steady segment's exercise with a cardio exercise dropped on it from the library", async () => {
    // arrange
    const user = await openSaturday({ saturday: cardio("Cardio", []) });
    await user.click(screen.getByRole("button", { name: "Intervals" }));
    await user.click(
      screen.getAllByRole("button", { name: "Replace Treadmill walk" })[0],
    );
    const [first] = segments("Intervals");
    const minutesBefore = within(first).getByRole("spinbutton", {
      name: "Minutes",
    });
    const checkedIndex = (segment: HTMLElement) =>
      within(segment)
        .getAllByRole("radio")
        .findIndex((radio) => (radio as HTMLInputElement).checked);
    const intensityBefore = checkedIndex(first);

    // act
    dragOnto(
      within(libraryPane()).getByRole("button", { name: "Add Rowing machine" }),
      first,
    );

    // assert
    const [replaced] = segments("Intervals");
    expect(
      await within(replaced).findByRole("button", { name: "Rowing machine" }),
    ).toBeInTheDocument();
    expect(
      within(replaced).getByRole("spinbutton", { name: "Minutes" }),
    ).toHaveValue(Number((minutesBefore as HTMLInputElement).value));
    expect(checkedIndex(replaced)).toBe(intensityBefore);
  });
});

describe("incomplete segments", () => {
  it("says a steady segment names no exercise, offers to choose one, and counts the day as empty until it does", async () => {
    // arrange
    const user = await openSaturday({
      saturday: cardio("Cardio", [steady(10, "")]),
    });
    const [incomplete] = segments("Cardio");

    // assert
    expect(incomplete).toHaveTextContent("No exercise yet");
    await advance(SAVE_DELAY_MS);

    // act
    await user.click(
      within(incomplete).getByRole("button", { name: "Choose exercise" }),
    );
    await user.click(
      within(libraryPane()).getByRole("button", { name: "Add Treadmill walk" }),
    );
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    expect(segments("Cardio")[0]).not.toHaveTextContent("No exercise yet");
    expect(
      BlockFilling.hasEmptyCardioDay(saveRequests[0].content.plan.blocks[0]),
    ).toBe(false);
  });

  it("says an intervals segment holds no exercise, and counts the day as empty", async () => {
    // arrange
    const saturday = cardio("Cardio", [rounds([])]);

    // act
    await openSaturday({ saturday });

    // assert
    const [incomplete] = segments("Cardio");
    expect(incomplete).toHaveTextContent("No exercises yet");
    expect(
      within(incomplete).queryByRole("list", { name: "Interval exercises" }),
    ).not.toBeInTheDocument();
    expect(
      BlockFilling.hasEmptyCardioDay(contentWith({ saturday }).plan.blocks[0]),
    ).toBe(true);
  });
});

describe("saving a cardio session with the draft", () => {
  it("sends one save holding the cardio session as shown, and the day's card follows at once", async () => {
    // arrange
    const user = await openSaturday({ saturday: cardio("Cardio", []) });

    // act
    await user.click(screen.getByRole("button", { name: "Intervals" }));
    await advance(SAVE_DELAY_MS);

    // assert
    expect(dayCard("Saturday")).toHaveTextContent("26 min");
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    const [saved] = savedCardio(saveRequests[0]);
    expect(saved.name).toBe("Intervals");
    expect(saved.segments.map((segment) => segment.kind)).toEqual([
      "steady",
      "rounds",
      "steady",
    ]);
    await waitFor(() =>
      expect(screen.getByText(/^Jane Doe · v1 draft/)).toHaveTextContent(
        "Saved",
      ),
    );
  });

  it("keeps a change that failed to save, and the retry sends the same content", async () => {
    // arrange
    server.resetHandlers();
    answerSaves(() => new HttpResponse(null, { status: 500 }));
    const user = await openSaturday({ saturday: cardio("Cardio", []) });

    // act
    await user.click(screen.getByRole("button", { name: "Easy cardio" }));
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    expect(
      await screen.findByText(/stopping your latest changes from saving/),
    ).toBeInTheDocument();
    expect(segmentKinds("Easy cardio")).toEqual(["Steady"]);

    // act
    server.resetHandlers();
    answerSaves(savedAt(FIRST_SAVE_AT));
    await user.click(screen.getByRole("button", { name: "Try again now" }));

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(2));
    expect(savedCardio(saveRequests[1])).toEqual(savedCardio(saveRequests[0]));
  });

  it("says the draft changed elsewhere when a cardio change is refused at its save", async () => {
    // arrange
    server.resetHandlers();
    answerSaves(() =>
      HttpResponse.json({ error: "changed-elsewhere" }, { status: 409 }),
    );
    const user = await openSaturday({ saturday: cardio("Cardio", []) });

    // act
    await user.click(screen.getByRole("button", { name: "Finisher" }));
    await advance(SAVE_DELAY_MS);

    // assert
    expect(
      await screen.findByRole("alertdialog", {
        name: "This draft changed elsewhere",
      }),
    ).toBeInTheDocument();
  });

  it("names the segments of a cardio day with intervals before it becomes a rest day", async () => {
    // arrange
    const user = await renderBuilder({
      saturday: cardio("Intervals", [
        steady(5),
        rounds([BURPEE.id]),
        steady(5),
      ]),
    });

    // act
    await chooseFromMenu(user, "Saturday options", "Rest");

    // assert
    const dialog = screen.getByRole("alertdialog", {
      name: "Make Saturday a rest day?",
    });
    expect(within(dialog).getByRole("listitem")).toHaveTextContent(
      "Intervals · 3 segments",
    );
  });
});

describe("the cardio session for a screen reader", () => {
  it("names the session, its list of segments, each segment by its kind with its number on its actions, the interval settings and each exercise's amount", async () => {
    // arrange, act
    await openSaturday({
      saturday: cardio("Cardio", [steady(10), rounds([BURPEE.id])]),
    });

    // assert
    expect(session("Cardio")).toBeInTheDocument();
    expect(segmentList("Cardio")).toBeInTheDocument();
    expect(
      within(segmentList("Cardio")).getByRole("article", {
        name: "Steady Treadmill walk",
      }),
    ).toBeInTheDocument();
    expect(
      within(segmentList("Cardio")).getByRole("article", {
        name: /^Intervals/,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "2. Intervals actions" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "Interval settings" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("spinbutton", { name: "Burpee reps" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("radiogroup", { name: "Burpee measured in" }),
    ).toBeInTheDocument();
  });
});
