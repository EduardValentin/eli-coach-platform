// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  createMemoryRouter,
  MemoryRouter,
  RouterProvider,
  type LoaderFunction,
} from "react-router";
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
  programTextsPath,
  programPublicationPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { ProgramDraftView } from "~/bounded-contexts/programs/training-programs/public/program-draft";
import {
  DailyTargetsCalculation,
  MealFilling,
  NO_CALORIE_CHANGES,
  NutritionWarnings,
  ProgramSuggestions,
  PublishWarnings,
  type Block,
  type BlockSetup,
  type ExerciseRow,
  type LibraryExercise,
  type MealPlan,
  type PlacedFood,
  type PlacedRecipe,
  type ProgramContent,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { Toaster } from "~/shared/design-system/toast";

import ProgramBuilderRoute from "~/surfaces/coach-portal/pages/client-program-builder/client-program-builder";
import { matchesNarrowerThan, stubMatchMedia } from "~test-support/viewport";

import { DraftReview } from "./draft-review";
import { dayHeaderOf } from "./meal-week";

type User = ReturnType<typeof userEvent.setup>;
type DraftView = Extract<ProgramDraftView, { state: "draft" }>;

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const OPENED_AT = "2026-11-23T09:00:00.000Z";
const SAVED_AT = "2026-11-23T09:01:00.000Z";
const TODAY = "2026-12-04T12:00:00.000Z";
const HER_START = "2026-12-13T08:00:00.000Z";
const HARD_DAYS =
  "Two hard days in a row without rest or easy cardio (Fri and Sat).";
const BEGINNER_STRENGTH = "Strength for a client whose level is beginner.";
const FULL_BODY_B_SUPERSET =
  "Full Body B supersets two exercises on the same muscle.";

const BLOCK_SETUP: BlockSetup = {
  splitShape: "full-body",
  trainingDays: 3,
  sessionMinutes: 60,
  dailySteps: 6000,
  language: "en",
};

const BARBELL_SQUAT: LibraryExercise = {
  id: "barbell-squat",
  name: "Barbell Back Squat",
  type: "resistance",
  unit: "reps",
  perSide: false,
  pattern: "squat",
  role: "main-compound",
  primaryMuscles: ["Quadriceps"],
  secondaryMuscles: [],
  equipment: ["Barbell"],
  tags: [],
  cues: "",
  videoPath: null,
  archived: false,
};

function beginnerPlan(): ProgramContent {
  let next = 0;

  return new ProgramSuggestions({
    libraryExercises: [],
    newId: () => `id-${(next += 1)}`,
  }).initialContent({ ...BLOCK_SETUP, level: "beginner" });
}

function squatRow(id: string, supersetGroup?: string): ExerciseRow {
  return {
    id,
    exerciseId: BARBELL_SQUAT.id,
    slot: "A",
    startSets: [
      {
        id: `${id}-set`,
        kind: "working",
        start: { reps: { min: 8, max: 10 }, rir: 2 },
      },
    ],
    restSeconds: 90,
    lastSetTechnique: "none",
    substitutions: [],
    progression: { kind: "double" },
    cues: "",
    touched: [],
    supersetGroup,
  };
}

function filledBlock(block: Block): Block {
  return {
    ...block,
    sessions: block.sessions.map((session) => ({
      ...session,
      rows: [squatRow(`${session.id}-row`)],
    })),
    cardioSessions: block.cardioSessions.map((cardio) => ({
      ...cardio,
      segments: cardio.segments.map((segment) => ({
        ...segment,
        exerciseId: "treadmill",
      })),
    })),
  };
}

// The beginner plan with nothing refusing its publication. Hypertrophy's
// Friday session sits before a moderate cardio day, so two hard days in a
// row are its one thing worth a look.
function filledPlan(): ProgramContent {
  const plan = beginnerPlan();

  return { ...plan, plan: { blocks: plan.plan.blocks.map(filledBlock) } };
}

function withBlock(
  content: ProgramContent,
  index: number,
  change: (block: Block) => Block,
): ProgramContent {
  return {
    ...content,
    plan: {
      blocks: content.plan.blocks.map((block, at) =>
        at === index ? change(block) : block,
      ),
    },
  };
}

function easyCardioOnly(block: Block): Block {
  return {
    ...block,
    cardioSessions: block.cardioSessions.map((cardio) => ({
      ...cardio,
      segments: cardio.segments.map((segment) => ({
        ...segment,
        intensity: "easy" as const,
      })),
    })),
  };
}

function quietPlan(): ProgramContent {
  const plan = filledPlan();

  return { ...plan, plan: { blocks: plan.plan.blocks.map(easyCardioOnly) } };
}

function supersetInFullBodyB(block: Block): Block {
  const [a, b, ...rest] = block.sessions;

  return {
    ...block,
    sessions: [
      a,
      {
        ...b,
        rows: [
          squatRow(`${b.id}-first`, "s1"),
          squatRow(`${b.id}-second`, "s1"),
        ],
      },
      ...rest,
    ],
  };
}

function draftView(overrides: Partial<DraftView> = {}): DraftView {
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
    content: filledPlan(),
    guideTexts: {},
    changeNote: "",
    updatedAt: OPENED_AT,
    startingBlockSetup: BLOCK_SETUP,
    libraryExercises: [],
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
    ...overrides,
  };
}

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => {};
  stubMatchMedia((query) => query.includes("min-width"));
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
  server.use(
    http.put(`*${programDraftSavePath(CLIENT_ID)}`, () =>
      HttpResponse.json({ status: "saved", updatedAt: SAVED_AT }),
    ),
  );
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

async function renderBuilder(view: DraftView): Promise<User> {
  return renderBuilderAt(programBuilderPath(CLIENT_ID), () => view);
}

/** Opens the builder on its Texts, where leaving them loads the draft again: the section a warning opens shows only once `finishLoading` is called. */
async function renderTextsLeavingSlowly(view: DraftView) {
  let finishLoading = () => {};
  const loaded = new Promise<void>((resolve) => {
    finishLoading = resolve;
  });
  const user = await renderBuilderAt(
    programTextsPath(CLIENT_ID),
    async ({ request }) => {
      if (!request.url.endsWith(programTextsPath(CLIENT_ID))) await loaded;

      return view;
    },
  );

  return { user, finishLoading };
}

async function renderBuilderAt(
  path: string,
  loader: LoaderFunction,
): Promise<User> {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const router = createMemoryRouter(
    [
      {
        Component: ProgramBuilderRoute,
        loader,
        path: `/coach/${PROGRAM_BUILDER_ROUTE_SEGMENT}`,
      },
    ],
    { initialEntries: [path] },
  );
  render(
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>,
  );
  await screen.findAllByRole("heading", { level: 1 });

  return user;
}

function count(name: string): HTMLElement {
  return screen.getByRole("button", { name });
}

function countNames(): string[] {
  return screen
    .queryAllByRole("button", {
      name: / (to fix before publishing|in the draft|worth a look)$/,
    })
    .map((button) => button.getAttribute("aria-label") ?? "");
}

function review(): HTMLElement {
  return screen.getByRole("dialog", { name: "Review the draft" });
}

function entriesUnder(part: HTMLElement): string[] {
  return within(part)
    .getAllByRole("listitem")
    .map((entry) => entry.textContent?.replace(/\s+/g, " ").trim() ?? "");
}

function worthALook(): HTMLElement {
  return within(review()).getByRole("region", {
    name: /worth a look$/,
  });
}

function focused(): HTMLElement {
  return document.activeElement as HTMLElement;
}

function entryHolding(element: HTMLElement): HTMLElement {
  const entry = element.closest("li");
  if (!entry) throw new Error("The element is not inside a list item");

  return entry;
}

async function openReview(user: User, name: string) {
  await user.click(count(name));
  await screen.findByRole("dialog", { name: "Review the draft" });
}

async function chooseOption(user: User, field: string, option: string) {
  await user.click(screen.getByRole("combobox", { name: field }));
  await user.click(await screen.findByRole("option", { name: option }));
}

async function openBlock(user: User, name: RegExp, heading: string) {
  await user.click(
    within(
      screen.getByRole("navigation", { name: "Program sections" }),
    ).getByRole("button", { name }),
  );
  await screen.findByRole("heading", { level: 1, name: heading });
}

async function removeBlock(user: User, name: string) {
  await user.click(screen.getByRole("button", { name }));
  const confirm = screen.queryByRole("button", { name: "Remove block" });
  if (confirm) await user.click(confirm);
}

function isOpenSession(name: string): boolean {
  return (
    within(screen.getByRole("article", { name })).queryByRole("textbox", {
      name: "Session name",
    }) !== null
  );
}

describe("the draft review count in the top bar", () => {
  it("is not drawn while nothing refuses and nothing is worth a look", async () => {
    // arrange, act
    await renderBuilder(draftView({ content: quietPlan() }));

    // assert
    expect(countNames()).toEqual([]);
  });

  it("counts what refuses publishing, naming one problem or several", async () => {
    // arrange, act
    await renderBuilder(draftView({ content: beginnerPlan() }));

    // assert
    expect(countNames()).toEqual(["2 problems to fix before publishing"]);
    expect(count("2 problems to fix before publishing")).toHaveTextContent(
      /^2$/,
    );

    // arrange, act
    cleanup();
    await renderBuilder(
      draftView({ content: { ...beginnerPlan(), plan: { blocks: [] } } }),
    );

    // assert
    expect(countNames()).toEqual(["1 problem to fix before publishing"]);
  });

  it("counts what is worth a look when nothing refuses", async () => {
    // arrange, act
    await renderBuilder(draftView());

    // assert
    expect(countNames()).toEqual(["1 thing worth a look"]);
    expect(count("1 thing worth a look")).toHaveTextContent(/^1$/);
  });

  it("follows her edits: a refusal she adds takes over the count, and the count goes once the last warning is cleared", async () => {
    // arrange
    const user = await renderBuilder(draftView());
    await openBlock(user, /^1\s?Foundation/, "Block 1 · Foundation");

    // act
    await chooseOption(user, "Block type", "Deload");

    // assert
    expect(countNames()).toEqual(["1 problem to fix before publishing"]);
    await openReview(user, "1 problem to fix before publishing");
    expect(
      entriesUnder(
        within(review()).getByRole("list", { name: "Before you can publish" }),
      ),
    ).toEqual(["The plan cannot start with a Deload"]);
    expect(entriesUnder(worthALook())).toEqual([HARD_DAYS]);
    expect(
      within(review()).getByRole("list", { name: "1 thing worth a look" }),
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");

    // act
    await chooseOption(user, "Block type", "Foundation");

    // assert
    expect(countNames()).toEqual(["1 thing worth a look"]);

    // act
    await user.click(
      within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole(
        "button",
        { name: "Overview" },
      ),
    );
    await removeBlock(user, "Remove block 2, Hypertrophy");
    await removeBlock(user, "Remove block 2, Deload");

    // assert
    await waitFor(() => expect(countNames()).toEqual([]));
  });

  it("follows the level she sets in the program's settings", async () => {
    // arrange
    const user = await renderBuilder(draftView());

    // act
    await chooseOption(user, "Level", "Advanced");

    // assert
    expect(countNames()).toEqual(["2 things worth a look"]);
    await openReview(user, "2 things worth a look");
    expect(entriesUnder(worthALook())).toEqual([
      "More than 5 loading weeks without a Deload.",
      HARD_DAYS,
    ]);
  });

  it("counts her start date while it is ahead and lists it as text, not a control", async () => {
    // arrange
    const user = await renderBuilder(
      draftView({ now: TODAY, publishOpensAt: HER_START }),
    );

    // act
    await openReview(user, "1 problem to fix before publishing");

    // assert
    const refusals = within(review()).getByRole("list", {
      name: "Before you can publish",
    });
    expect(entriesUnder(refusals)).toEqual(["Publishing opens on 13 December"]);
    expect(within(refusals).queryByRole("button")).not.toBeInTheDocument();
  });

  it("names the count and the list's first part after the draft once her coaching has ended", async () => {
    // arrange
    const user = await renderBuilder(
      draftView({ content: beginnerPlan(), coachingEnded: true }),
    );

    // act
    await openReview(user, "2 problems in the draft");

    // assert
    expect(
      within(review()).getByRole("heading", { name: "Problems in the draft" }),
    ).toBeInTheDocument();
    expect(
      within(review()).queryByRole("heading", {
        name: "Before you can publish",
      }),
    ).not.toBeInTheDocument();
  });

  it("still counts and lists her start date under Problems in the draft once her coaching has ended", async () => {
    // arrange
    const user = await renderBuilder(
      draftView({
        coachingEnded: true,
        now: TODAY,
        publishOpensAt: HER_START,
      }),
    );

    // act
    await openReview(user, "1 problem in the draft");

    // assert
    expect(
      entriesUnder(
        within(review()).getByRole("list", { name: "Problems in the draft" }),
      ),
    ).toEqual(["Publishing opens on 13 December"]);
  });
});

describe("the Review the draft list", () => {
  it("shows what refuses before what is worth a look", async () => {
    // arrange
    const user = await renderBuilder(draftView({ content: beginnerPlan() }));

    // act
    await openReview(user, "2 problems to fix before publishing");

    // assert
    const headings = within(review())
      .getAllByRole("heading")
      .map((heading) => heading.textContent);
    expect(headings).toEqual([
      "Review the draft",
      "Before you can publish",
      "1 thing worth a look",
    ]);
  });

  it("leaves out a part with no entries", async () => {
    // arrange
    const user = await renderBuilder(draftView());

    // act
    await openReview(user, "1 thing worth a look");

    // assert
    expect(
      within(review()).queryByRole("heading", {
        name: "Before you can publish",
      }),
    ).not.toBeInTheDocument();
    expect(entriesUnder(worthALook())).toEqual([HARD_DAYS]);
  });

  it("closes on choosing a block's entry, opens the block and puts focus on its heading", async () => {
    // arrange
    const user = await renderBuilder(draftView());
    await openReview(user, "1 thing worth a look");

    // act
    await user.click(
      within(worthALook()).getByRole("button", { name: HARD_DAYS }),
    );

    // assert
    await waitFor(() =>
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: "Block 2 · Hypertrophy",
        }),
      ).toHaveFocus(),
    );
    expect(
      screen.queryByRole("dialog", { name: "Review the draft" }),
    ).not.toBeInTheDocument();
  });

  it("opens the block with the session an entry names open", async () => {
    // arrange
    const user = await renderBuilder(
      draftView({
        content: withBlock(filledPlan(), 1, supersetInFullBodyB),
        libraryExercises: [BARBELL_SQUAT],
      }),
    );
    await openReview(user, "2 things worth a look");

    // act
    await user.click(
      within(worthALook()).getByRole("button", {
        name: FULL_BODY_B_SUPERSET,
      }),
    );

    // assert
    await waitFor(() =>
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: "Block 2 · Hypertrophy",
        }),
      ).toHaveFocus(),
    );
    expect(isOpenSession("Full Body B")).toBe(true);
    expect(isOpenSession("Full Body A")).toBe(false);
  });

  it("keeps her in the block she is in, with focus on its heading, when the entry names it", async () => {
    // arrange
    const user = await renderBuilder(draftView());
    await openBlock(user, /^2\s?Hypertrophy/, "Block 2 · Hypertrophy");
    await openReview(user, "1 thing worth a look");

    // act
    await user.click(
      within(worthALook()).getByRole("button", { name: HARD_DAYS }),
    );

    // assert
    await waitFor(() =>
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: "Block 2 · Hypertrophy",
        }),
      ).toHaveFocus(),
    );
    expect(
      screen.queryByRole("dialog", { name: "Review the draft" }),
    ).not.toBeInTheDocument();
  });

  it("lists Strength for a beginner as text, not a control", async () => {
    // arrange
    const user = await renderBuilder(
      draftView({
        content: withBlock(filledPlan(), 1, (block) => ({
          ...block,
          type: "strength",
        })),
      }),
    );

    // act
    await openReview(user, "2 things worth a look");

    // assert
    expect(entriesUnder(worthALook())).toContain(BEGINNER_STRENGTH);
    expect(
      within(worthALook()).queryByRole("button", { name: BEGINNER_STRENGTH }),
    ).not.toBeInTheDocument();
  });

  it("draws a warning that opens a place as one row button with an arrow, and one that opens none as a row without", async () => {
    // arrange
    const user = await renderBuilder(
      draftView({
        content: withBlock(filledPlan(), 1, (block) => ({
          ...block,
          type: "strength",
        })),
      }),
    );

    // act
    await openReview(user, "2 things worth a look");

    // assert
    const opensAPlace = within(worthALook()).getByRole("button", {
      name: HARD_DAYS,
    });
    expect(
      within(entryHolding(opensAPlace)).queryByRole("button"),
    ).toBeInTheDocument();
    const opensNoPlace = within(worthALook()).getByText(BEGINNER_STRENGTH);
    expect(
      within(entryHolding(opensNoPlace)).queryByRole("button"),
    ).not.toBeInTheDocument();
  });

  it("opens from the keyboard and closes on Escape with focus back on the count", async () => {
    // arrange
    const user = await renderBuilder(draftView());
    const theCount = count("1 thing worth a look");
    theCount.focus();

    // act
    await user.keyboard("{Enter}");
    await screen.findByRole("dialog", { name: "Review the draft" });
    await user.keyboard("{Escape}");

    // assert
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Review the draft" }),
      ).not.toBeInTheDocument(),
    );
    expect(theCount).toHaveFocus();
  });
});

describe("nutrition in the Review the draft list", () => {
  const TAHINI: PlacedFood = {
    id: "item-tahini",
    kind: "food",
    foodId: "tahini",
    name: "Tahini",
    icon: "apple",
    grams: 100,
    per100g: { kcal: 595, protein: 17, carb: 21, fat: 54 },
  };
  const CALCULATION = new DailyTargetsCalculation({
    ...draftView().nutritionFacts,
    gender: "female",
  });
  const ONE_MEAL_HELD: MealPlan = {
    meals: [{ id: "lunch", name: "Lunch", time: "13:00" }],
    filledMeals: [{ day: "tue", mealId: "lunch", items: [TAHINI] }],
  };

  function draftHolding(mealPlan: MealPlan): Partial<DraftView> {
    return {
      content: {
        ...withBlock(filledPlan(), 1, supersetInFullBodyB),
        nutrition: {
          mealPlan,
          dailyTargets: CALCULATION.withDailyCalories(
            CALCULATION.shown(undefined),
            451,
          ),
        },
      },
      libraryExercises: [BARBELL_SQUAT],
      clientAllergens: {
        status: "recorded",
        known: ["sesame"],
        inOwnWords: [],
      },
      foodAllergens: { tahini: ["sesame"] },
    };
  }

  it("lists training and nutrition warnings together, as many as the count says", async () => {
    // arrange
    const user = await renderBuilder(draftView(draftHolding(ONE_MEAL_HELD)));

    // act
    await openReview(user, "5 things worth a look");

    // assert
    expect(
      within(worthALook()).getByRole("heading", {
        name: "5 things worth a look",
      }),
    ).toBeInTheDocument();
    expect(entriesUnder(worthALook())).toEqual([
      HARD_DAYS,
      FULL_BODY_B_SUPERSET,
      "6 meals are empty.",
      "Tuesday is 144 kcal over.",
      "Tuesday lunch contains sesame (Tahini).",
    ]);
  });

  it("counts and lists the training warnings alone once the last placed item is removed", async () => {
    // arrange
    const user = await renderBuilder(draftView(draftHolding(ONE_MEAL_HELD)));
    await user.click(
      within(
        screen.getByRole("navigation", { name: "Program sections" }),
      ).getByRole("button", { name: "Meal plan" }),
    );
    await user.click(
      await screen.findByRole("button", { name: /^Tuesday, Lunch:/ }),
    );
    expect(countNames()).toEqual(["5 things worth a look"]);

    // act
    await user.click(
      await screen.findByRole("button", { name: "Remove Tahini" }),
    );
    await openReview(user, "2 things worth a look");

    // assert
    expect(
      within(worthALook()).getByRole("heading", {
        name: "2 things worth a look",
      }),
    ).toBeInTheDocument();
    expect(entriesUnder(worthALook())).toEqual([
      HARD_DAYS,
      FULL_BODY_B_SUPERSET,
    ]);
  });

  it("recounts in place when the last placed item goes while the list is open", async () => {
    // arrange
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { client, content } = draftView();
    const reviewOf = (mealPlan: MealPlan) => (
      <MemoryRouter>
        <DraftReview
          blocks={content.plan.blocks}
          client={client}
          coachingEnded={false}
          arriveAtFinding={() => null}
          onOpenFinding={() => {}}
          onRestore={() => {}}
          refusals={[]}
          warnings={[
            ...PublishWarnings.of(
              withBlock(content, 1, supersetInFullBodyB).plan.blocks,
              {
                level: "beginner",
                exercisesById: new Map([[BARBELL_SQUAT.id, BARBELL_SQUAT]]),
              },
            ),
            ...NutritionWarnings.of({
              mealPlan,
              dailyCalories: 451,
              clientAllergens: {
                status: "recorded",
                known: ["sesame"],
                inOwnWords: [],
              },
              foodAllergens: { tahini: ["sesame"] },
            }),
          ]}
        />
      </MemoryRouter>
    );
    const { rerender } = render(reviewOf(ONE_MEAL_HELD));
    await openReview(user, "5 things worth a look");

    // act
    rerender(reviewOf(MealFilling.withoutItem(ONE_MEAL_HELD, TAHINI.id)));

    // assert
    expect(
      within(worthALook()).getByRole("heading", {
        name: "2 things worth a look",
      }),
    ).toBeInTheDocument();
    expect(entriesUnder(worthALook())).toEqual([
      HARD_DAYS,
      FULL_BODY_B_SUPERSET,
    ]);
    expect(countNames()).toEqual(["2 things worth a look"]);
  });

  const SESAME_BOWL: PlacedRecipe = {
    id: "item-bowl",
    kind: "recipe",
    recipeId: "bowl",
    name: "Sesame bowl",
    icon: null,
    prepMinutes: 5,
    cookMinutes: 10,
    instructions: "",
    ingredients: [
      {
        foodId: "rice",
        name: "Rice",
        grams: 100,
        method: "boiled",
        per100g: { kcal: 130, protein: 3, carb: 28, fat: 0 },
      },
      {
        foodId: "tahini",
        name: "Tahini",
        grams: 20,
        method: "raw",
        per100g: TAHINI.per100g,
      },
    ],
  };
  const TAHINI_TWICE_AROUND_A_BOWL: MealPlan = {
    ...ONE_MEAL_HELD,
    filledMeals: [
      {
        day: "tue",
        mealId: "lunch",
        items: [TAHINI, SESAME_BOWL, { ...TAHINI, id: "item-tahini-again" }],
      },
    ],
  };
  const TAHINI_ALONE = "Tuesday lunch contains sesame (Tahini).";
  const TUESDAY_OVER = "Tuesday is 144 kcal over.";

  function draftWithBowl(): Partial<DraftView> {
    return {
      ...draftHolding(TAHINI_TWICE_AROUND_A_BOWL),
      foodAllergens: { tahini: ["sesame"], rice: [] },
    };
  }

  function railEntry(name: string): HTMLElement {
    return within(
      screen.getByRole("navigation", { name: "Program sections" }),
    ).getByRole("button", { name });
  }

  function mealPane(name: string): HTMLElement | null {
    return screen.queryByRole("complementary", { name });
  }

  function tuesdayHeader(): HTMLElement {
    return screen.getByRole("rowheader", { name: "Tuesday" });
  }

  function openDrawer(name: string): HTMLElement | null {
    return screen.queryByRole("dialog", { name, hidden: true });
  }

  const LEAVING = "list-out";

  /** jsdom runs no CSS animation, so a closed list leaves at once there. This keeps it leaving, as a browser does, until `finishLeaving`. */
  function keepClosedListsLeaving() {
    const computedStyleOf = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation(
      (element, pseudoElement) => {
        const style = computedStyleOf(element, pseudoElement);
        if (element.getAttribute("role") !== "dialog") return style;

        return new Proxy(style, {
          get(real, property) {
            if (property === "animationName") {
              return element.getAttribute("data-state") === "closed"
                ? LEAVING
                : "list-in";
            }
            const value: unknown = Reflect.get(real, property);

            return typeof value === "function" ? value.bind(real) : value;
          },
        });
      },
    );
  }

  function finishLeaving(list: HTMLElement) {
    const ended = new Event("animationend", { bubbles: true });
    fireEvent(list, Object.assign(ended, { animationName: LEAVING }));
  }

  describe.each([
    {
      list: "Review the draft",
      opener: { name: /worth a look$/ },
    },
    {
      list: "Publish version 1",
      opener: { name: "Publish" },
    },
  ])("a nutrition warning chosen under $list", ({ list, opener }) => {
    /** Chooses the warning, or the one at `position` among those reading the same, and waits for the list to go. */
    async function choose(user: User, sentence: string, position = 0) {
      await user.click(screen.getByRole("button", opener));
      const listed = await screen.findByRole("dialog", { name: list });
      await user.click(
        within(listed).getAllByRole("button", { name: sentence })[position],
      );
      await waitFor(() =>
        expect(
          screen.queryByRole("dialog", { name: list }),
        ).not.toBeInTheDocument(),
      );
    }

    it("opens the first empty meal on its picker, with focus on the meal's title", async () => {
      // arrange
      const user = await renderBuilder(draftView(draftHolding(ONE_MEAL_HELD)));

      // act
      await choose(user, "6 meals are empty.");

      // assert
      await waitFor(() =>
        expect(document.activeElement).toHaveTextContent(/^Monday · Lunch$/),
      );
      expect(railEntry("Meal plan")).toHaveAttribute("aria-current", "true");
      expect(
        within(mealPane("Monday · Lunch")!).getByRole("tablist", {
          name: "What to add",
        }),
      ).toBeInTheDocument();
    });

    it("shows the week with focus on the day's row header, which says how far off target the day is", async () => {
      // arrange
      const user = await renderBuilder(draftView(draftHolding(ONE_MEAL_HELD)));
      await user.click(railEntry("Meal plan"));
      await user.click(
        await screen.findByRole("button", { name: /^Tuesday, Lunch:/ }),
      );
      expect(mealPane("Tuesday · Lunch")).toBeInTheDocument();
      const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");

      // act
      await choose(user, TUESDAY_OVER);

      // assert
      await waitFor(() => expect(tuesdayHeader()).toHaveFocus());
      expect(mealPane("Tuesday · Lunch")).not.toBeInTheDocument();
      expect(tuesdayHeader()).toHaveAccessibleDescription(
        "144 kcal over target",
      );
      const row = tuesdayHeader().closest("tr");
      expect(row).toHaveClass("has-[th:focus]:bg-surface-brand-soft");
      expect(tuesdayHeader()).toHaveClass("focus:bg-surface-brand-soft");
      expect(scrollIntoView.mock.contexts).toContain(row);
      expect(scrollIntoView).toHaveBeenLastCalledWith({
        behavior: "instant",
        block: "center",
        inline: "start",
      });

      // act
      await user.tab();

      // assert
      expect(tuesdayHeader()).not.toHaveFocus();
      scrollIntoView.mockRestore();
    });

    it("opens the meal with focus on the name of a food placed on its own", async () => {
      // arrange
      const user = await renderBuilder(draftView(draftHolding(ONE_MEAL_HELD)));
      const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");

      // act
      await choose(user, TAHINI_ALONE);

      // assert
      const name = await within(
        await screen.findByRole("complementary", { name: "Tuesday · Lunch" }),
      ).findByRole("heading", { level: 3, name: "Tahini" });
      await waitFor(() => expect(name).toHaveFocus());
      expect(name.closest("li")).toHaveClass(
        "has-[[data-item-name]:focus]:bg-surface-brand-soft",
        "rounded-field",
      );
      expect(scrollIntoView.mock.contexts).toContain(name);
      expect(scrollIntoView).toHaveBeenLastCalledWith({
        behavior: "instant",
        block: "center",
      });
      scrollIntoView.mockRestore();
    });

    it("gives the focus to the ingredient's name when the food is part of a recipe", async () => {
      // arrange
      const user = await renderBuilder(draftView(draftWithBowl()));

      // act
      await choose(
        user,
        "Tuesday lunch contains sesame (Tahini in Sesame bowl).",
      );

      // assert
      const ingredients = within(
        await screen.findByRole("complementary", { name: "Tuesday · Lunch" }),
      ).getByRole("list", { name: "Ingredients of Sesame bowl" });
      await waitFor(() => expect(ingredients).toContainElement(focused()));
      expect(focused()).toHaveTextContent(/^Tahini · raw$/);
      const row = focused().closest("li");
      expect(row).toHaveClass(
        "has-[[data-ingredient-name]:focus]:bg-surface-brand-soft",
      );
      expect(row).not.toHaveClass("rounded-field");
    });

    it("gives the focus to the second of two placements of one food when its own warning is chosen", async () => {
      // arrange
      const user = await renderBuilder(draftView(draftWithBowl()));

      // act
      await choose(user, TAHINI_ALONE, 1);

      // assert
      const pane = await screen.findByRole("complementary", {
        name: "Tuesday · Lunch",
      });
      const [first, second] = within(pane).getAllByRole("heading", {
        level: 3,
        name: "Tahini",
      });
      await waitFor(() => expect(second).toHaveFocus());
      expect(first).not.toHaveFocus();
    });

    it("shows the placed items of a meal that was open on its picker", async () => {
      // arrange
      const user = await renderBuilder(draftView(draftHolding(ONE_MEAL_HELD)));
      await user.click(railEntry("Meal plan"));
      await user.click(
        await screen.findByRole("button", { name: /^Tuesday, Lunch:/ }),
      );
      await user.click(
        screen.getByRole("button", { name: "Add recipe or food" }),
      );

      // act
      await choose(user, TAHINI_ALONE);

      // assert
      await waitFor(() =>
        expect(
          within(mealPane("Tuesday · Lunch")!).getByRole("heading", {
            level: 3,
            name: "Tahini",
          }),
        ).toHaveFocus(),
      );
    });

    it("shows the placed items of a meal that was open on a recipe's alternatives", async () => {
      // arrange
      const user = await renderBuilder(draftView(draftWithBowl()));
      await user.click(railEntry("Meal plan"));
      await user.click(
        await screen.findByRole("button", { name: /^Tuesday, Lunch:/ }),
      );
      await user.click(
        screen.getByRole("button", {
          name: "Add an alternative to Sesame bowl",
        }),
      );
      expect(mealPane("Alternatives")).toBeInTheDocument();

      // act
      await choose(user, TAHINI_ALONE);

      // assert
      await waitFor(() =>
        expect(
          within(mealPane("Tuesday · Lunch")!).getAllByRole("heading", {
            level: 3,
            name: "Tahini",
          })[0],
        ).toHaveFocus(),
      );
    });

    it("closes Meals & times beside the week", async () => {
      // arrange
      const user = await renderBuilder(draftView(draftHolding(ONE_MEAL_HELD)));
      await user.click(railEntry("Meal plan"));
      await user.click(
        await screen.findByRole("button", { name: "Meals & times" }),
      );
      expect(mealPane("Meals & times")).toBeInTheDocument();

      // act
      await choose(user, TAHINI_ALONE);

      // assert
      await waitFor(() =>
        expect(mealPane("Tuesday · Lunch")).toBeInTheDocument(),
      );
      expect(mealPane("Meals & times")).not.toBeInTheDocument();
    });

    it("returns to the base week from the week of a phase, closing its extras", async () => {
      // arrange
      const held = draftHolding(ONE_MEAL_HELD);
      const user = await renderBuilder(
        draftView({
          ...held,
          content: {
            ...held.content!,
            nutrition: {
              ...held.content!.nutrition,
              cyclePhases: {
                calorieChanges: { ...NO_CALORIE_CHANGES, luteal: 100 },
              },
            },
          },
          cycle: {
            cycleMode: "adapted",
            lastPeriodStart: "2026-11-09",
            cycleLengthDays: 28,
            today: "2026-11-23",
          },
        }),
      );
      await user.click(railEntry("Meal plan"));
      await chooseOption(user, "Week shown", "Luteal +100 kcal");
      await user.click(screen.getByRole("button", { name: "Luteal extras" }));
      expect(mealPane("Luteal extras")).toBeInTheDocument();

      // act
      await choose(user, TAHINI_ALONE);

      // assert
      await waitFor(() =>
        expect(mealPane("Tuesday · Lunch")).toBeInTheDocument(),
      );
      expect(mealPane("Luteal extras")).not.toBeInTheDocument();
      expect(
        screen.getByRole("combobox", { name: "Week shown" }),
      ).toHaveTextContent("Base week");
    });

    it("selects the Meal plan first when the day is chosen from a block", async () => {
      // arrange
      const user = await renderBuilder(draftView(draftHolding(ONE_MEAL_HELD)));
      await openBlock(user, /^2\s?Hypertrophy/, "Block 2 · Hypertrophy");

      // act
      await choose(user, TUESDAY_OVER);

      // assert
      await waitFor(() => expect(tuesdayHeader()).toHaveFocus());
      expect(railEntry("Meal plan")).toHaveAttribute("aria-current", "true");
      expect(
        screen.getByRole("heading", { level: 1, name: "Nutrition" }),
      ).toBeInTheDocument();
    });

    it("selects the Meal plan first when a placed food is chosen from Daily targets", async () => {
      // arrange
      const user = await renderBuilder(draftView(draftHolding(ONE_MEAL_HELD)));
      await user.click(railEntry("Daily targets"));
      await screen.findByRole("heading", { level: 2, name: "Daily targets" });

      // act
      await choose(user, TAHINI_ALONE);

      // assert
      await waitFor(() =>
        expect(
          within(mealPane("Tuesday · Lunch")!).getByRole("heading", {
            level: 3,
            name: "Tahini",
          }),
        ).toHaveFocus(),
      );
      expect(railEntry("Meal plan")).toHaveAttribute("aria-current", "true");
    });

    describe("when the list has closed before the Meal plan shows", () => {
      it.each([
        {
          sentence: TUESDAY_OVER,
          place: "the day's row header",
          destination: () => tuesdayHeader(),
        },
        {
          sentence: TAHINI_ALONE,
          place: "the placed food's name",
          destination: () =>
            within(mealPane("Tuesday · Lunch")!).getByRole("heading", {
              level: 3,
              name: "Tahini",
            }),
        },
      ])(
        "gives the focus to $place once it shows, and never scrolls to it again",
        async ({ sentence, destination }) => {
          // arrange
          const { user, finishLoading } = await renderTextsLeavingSlowly(
            draftView(draftHolding(ONE_MEAL_HELD)),
          );
          await choose(user, sentence);
          await waitFor(() => expect(focused().tagName).toBe("H1"));
          const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");

          // act
          finishLoading();

          // assert
          await waitFor(() => expect(destination()).toHaveFocus());
          expect(scrollIntoView).toHaveBeenLastCalledWith(
            expect.objectContaining({ behavior: "instant", block: "center" }),
          );

          // act
          scrollIntoView.mockClear();
          await user.tab();
          destination().focus();

          // assert
          expect(scrollIntoView).not.toHaveBeenCalled();
        },
      );

      it("gives the focus to the empty meal's title once its panel shows", async () => {
        // arrange
        const { user, finishLoading } = await renderTextsLeavingSlowly(
          draftView(draftHolding(ONE_MEAL_HELD)),
        );
        await choose(user, "6 meals are empty.");
        await waitFor(() => expect(focused().tagName).toBe("H1"));

        // act
        finishLoading();

        // assert
        await waitFor(() =>
          expect(focused()).toHaveTextContent(/^Monday · Lunch$/),
        );
      });

      it("leaves the focus where she moved it meanwhile", async () => {
        // arrange
        const { user, finishLoading } = await renderTextsLeavingSlowly(
          draftView(draftHolding(ONE_MEAL_HELD)),
        );
        await choose(user, TUESDAY_OVER);
        await waitFor(() => expect(focused().tagName).toBe("H1"));
        const publish = screen.getByRole("button", { name: "Publish" });
        publish.focus();
        const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");

        // act
        finishLoading();
        await waitFor(() => expect(tuesdayHeader()).toBeInTheDocument());

        // assert
        expect(publish).toHaveFocus();

        // act
        tuesdayHeader().focus();

        // assert
        expect(scrollIntoView).not.toHaveBeenCalled();
      });
    });

    describe("on a phone", () => {
      beforeEach(() => {
        stubMatchMedia((query) => matchesNarrowerThan(query, 390));
      });

      afterEach(() => {
        stubMatchMedia((query) => query.includes("min-width"));
      });

      it("gives the focus to the day's row header", async () => {
        // arrange
        const user = await renderBuilder(
          draftView(draftHolding(ONE_MEAL_HELD)),
        );

        // act
        await choose(user, TUESDAY_OVER);

        // assert
        await waitFor(() => expect(tuesdayHeader()).toHaveFocus());
      });

      it("opens the meal's drawer with the focus on the item", async () => {
        // arrange
        const user = await renderBuilder(
          draftView(draftHolding(ONE_MEAL_HELD)),
        );

        // act
        await choose(user, TAHINI_ALONE);

        // assert
        await waitFor(() =>
          expect(openDrawer("Tuesday · Lunch")).toBeInTheDocument(),
        );
        await waitFor(() =>
          expect(
            within(openDrawer("Tuesday · Lunch")!).getByRole("heading", {
              level: 3,
              name: "Tahini",
            }),
          ).toHaveFocus(),
        );
      });
    });

    describe("on a screen narrower than 80em", () => {
      beforeEach(() => {
        stubMatchMedia(
          (query) => query.includes("min-width") && !query.includes("80em"),
        );
      });

      afterEach(() => {
        stubMatchMedia((query) => query.includes("min-width"));
      });

      it("gives the focus to the item inside the meal's drawer, and to the meal's cell once the drawer closes", async () => {
        // arrange
        const user = await renderBuilder(
          draftView(draftHolding(ONE_MEAL_HELD)),
        );
        const focusedInTurn: string[] = [];
        const noteFocus = () => focusedInTurn.push(focused().textContent ?? "");
        document.addEventListener("focusin", noteFocus);

        // act
        await choose(user, TAHINI_ALONE);

        // assert
        const drawer = await screen.findByRole("dialog", {
          name: "Tuesday · Lunch",
        });
        await waitFor(() =>
          expect(
            within(drawer).getByRole("heading", { level: 3, name: "Tahini" }),
          ).toHaveFocus(),
        );
        expect(focusedInTurn).not.toContain("Tuesday · Lunch");
        document.removeEventListener("focusin", noteFocus);

        // act
        await user.click(within(drawer).getByRole("button", { name: "Close" }));

        // assert
        await waitFor(() =>
          expect(
            screen.getByRole("button", { name: /^Tuesday, Lunch:/ }),
          ).toHaveFocus(),
        );
      });

      it.each([
        {
          warning: "6 meals are empty.",
          drawer: "Monday · Lunch",
          focus: /^Monday · Lunch$/,
        },
        { warning: TAHINI_ALONE, drawer: "Tuesday · Lunch", focus: /^Tahini$/ },
      ])(
        "opens the drawer of $drawer only once the list has left",
        async ({ warning, drawer, focus }) => {
          // arrange
          keepClosedListsLeaving();
          const user = await renderBuilder(
            draftView(draftHolding(ONE_MEAL_HELD)),
          );
          await user.click(screen.getByRole("button", opener));
          const listed = await screen.findByRole("dialog", { name: list });

          // act
          await user.click(
            within(listed).getByRole("button", { name: warning }),
          );

          // assert
          await waitFor(() => expect(dayHeaderOf("tue")).toBeInTheDocument());
          expect(listed).toBeInTheDocument();
          expect(openDrawer(drawer)).not.toBeInTheDocument();

          // act
          finishLeaving(listed);

          // assert
          await waitFor(() => expect(openDrawer(drawer)).toBeInTheDocument());
          expect(listed).not.toBeInTheDocument();
          await waitFor(() => expect(focused()).toHaveTextContent(focus));
        },
      );
    });

    it("asks about unsaved changes only once the list has left", async () => {
      // arrange
      keepClosedListsLeaving();
      server.use(
        http.put(
          `*${programDraftSavePath(CLIENT_ID)}`,
          () => new HttpResponse(null, { status: 500 }),
        ),
      );
      const user = await renderBuilder(
        draftView({
          ...draftHolding(ONE_MEAL_HELD),
          clientAllergens: { status: "not-asked" },
        }),
      );
      await chooseOption(user, "Level", "Advanced");
      await vi.advanceTimersByTimeAsync(1_000);
      await screen.findByRole("alert");
      await user.click(screen.getByRole("button", opener));
      const listed = await screen.findByRole("dialog", { name: list });

      // act
      await user.click(
        within(listed).getByRole("link", {
          name: "Jane has not been asked about allergies.",
        }),
      );

      // assert
      await waitFor(() =>
        expect(listed).toHaveAttribute("data-state", "closed"),
      );
      expect(openDrawer("Unsaved changes")).not.toBeInTheDocument();

      // act
      finishLeaving(listed);

      // assert
      await waitFor(() =>
        expect(openDrawer("Unsaved changes")).toBeInTheDocument(),
      );
      expect(listed).not.toBeInTheDocument();
    });
  });

  it("publishes nothing and keeps her unsaved edits when a warning is chosen in the publish dialog", async () => {
    // arrange
    const publications: Request[] = [];
    server.use(
      http.put(
        `*${programDraftSavePath(CLIENT_ID)}`,
        () => new HttpResponse(null, { status: 500 }),
      ),
      http.post(`*${programPublicationPath(CLIENT_ID)}`, ({ request }) => {
        publications.push(request);

        return HttpResponse.json({ error: "no-program" }, { status: 404 });
      }),
    );
    const user = await renderBuilder(draftView(draftHolding(ONE_MEAL_HELD)));
    await user.click(railEntry("Meal plan"));
    await user.click(
      await screen.findByRole("button", { name: /^Tuesday, Lunch:/ }),
    );
    const grams = screen.getByRole("textbox", { name: "Grams of Tahini" });
    await user.clear(grams);
    await user.type(grams, "110");
    await user.click(screen.getByRole("button", { name: "Publish" }));
    const publishing = await screen.findByRole("dialog", {
      name: "Publish version 1",
    });

    // act
    await user.click(
      within(publishing).getByRole("button", { name: TAHINI_ALONE }),
    );

    // assert
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Publish version 1" }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(
        within(mealPane("Tuesday · Lunch")!).getByRole("heading", {
          level: 3,
          name: "Tahini",
        }),
      ).toHaveFocus(),
    );
    expect(
      screen.getByRole("textbox", { name: "Grams of Tahini" }),
    ).toHaveValue("110");
    expect(publications).toEqual([]);
  });
});

describe("the review of a later draft", () => {
  const PUBLISHED_AT = "2026-12-04T12:00:00.000Z";
  const HYPERTROPHY_UNFILLED =
    "Hypertrophy block 2 has sessions without exercises in the next 14 days";

  function withHypertrophyUnfilled(content: ProgramContent): ProgramContent {
    return withBlock(content, 1, (block) => ({
      ...block,
      sessions: block.sessions.map((session) => ({ ...session, rows: [] })),
    }));
  }

  // Version 2 started from the filled beginner plan published at noon UTC
  // on Friday 4 December 2026.
  function laterDraft(now: string): DraftView {
    return draftView({
      versionNumber: 2,
      now,
      content: withHypertrophyUnfilled(quietPlan()),
      publishedPlan: {
        versionNumber: 1,
        publishedAt: PUBLISHED_AT,
        dayOne: PUBLISHED_AT,
        blocks: quietPlan().plan.blocks,
      },
    });
  }

  it("refuses the next block while it is unfilled within 14 days of its start, and opens it", async () => {
    // arrange
    const user = await renderBuilder(laterDraft("2026-12-18T12:00:00.000Z"));
    await openReview(user, "1 problem to fix before publishing");
    const entry = within(review()).getByRole("button", {
      name: HYPERTROPHY_UNFILLED,
    });

    // act
    await user.click(entry);

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Block 2 · Hypertrophy",
      }),
    ).toHaveFocus();
  });

  it("does not refuse the next block a day earlier, 15 days before it starts", async () => {
    // arrange, act
    await renderBuilder(laterDraft("2026-12-17T12:00:00.000Z"));

    // assert
    expect(countNames()).toEqual([]);
  });
});
