// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
  type RenderOptions,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  createMemoryRouter,
  redirect,
  RouterProvider,
  type ClientLoaderFunctionArgs,
  type LoaderFunctionArgs,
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
  coachClientFoodAllergensPath,
  coachClientPath,
} from "~/bounded-contexts/clients/public/paths";
import { clientAction as recordOpening } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/coach/coach-check-in-form-opening";
import {
  clientLoader as readLatestForm,
  shouldRevalidate as latestFormIsReadOnOpening,
} from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/coach/coach-latest-check-in-form";
import type { ClientLatestCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";
import {
  COACH_CHECK_IN_FORM_OPENING_API_ROUTE,
  COACH_LATEST_CHECK_IN_FORM_API_ROUTE,
  coachLatestCheckInFormPath,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { exerciseEditorPath } from "~/bounded-contexts/programs/exercise-library/public/paths";
import { clientAction as ownFormulaAction } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/own-formula";
import { clientAction as ownFormulasAction } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/own-formulas";
import { clientAction as discardDraft } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/program-draft-discard";
import { clientAction as publishProgram } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/program-publication";
import type {
  OwnFormulaRequest,
  OwnFormulaView,
} from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import {
  PROGRAM_BUILDER_ROUTE_SEGMENT,
  programBuilderPath,
  programDraftDiscardPath,
  programDraftSavePath,
  programPagePath,
  programPublicationPath,
  programSetupPath,
  TRAINING_PROGRAMS_API_PATHS,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { ProgramDraftView } from "~/bounded-contexts/programs/training-programs/public/program-draft";
import {
  BlockEditing,
  DailyTargetsCalculation,
  NO_CALORIE_CHANGES,
  ProgramSuggestions,
  type Block,
  type BlockSetup,
  type CycleMode,
  type LibraryExercise,
  type MealHabits,
  type MealPlan,
  type PhaseCalorieChanges,
  type PhaseExtra,
  type PlacedFood,
  type ProgramContent,
  type Session,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  frameworkModeAction,
  frameworkModeLoader,
} from "~/composition-root/test-support/framework-mode-action";
import { Toaster } from "~/shared/design-system/toast";
import {
  chooseFormulaOption,
  formulaSelect,
} from "~test-support/own-formulas-page";
import { matchesNarrowerThan, stubMatchMedia } from "~test-support/viewport";

import ProgramBuilderRoute, {
  clientLoader as openBuilder,
  shouldRevalidate,
} from "./client-program-builder";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const SAVE_DELAY_MS = 800;
const RETRY_INTERVAL_MS = 15_000;
const OPENED_AT = "2026-11-23T09:00:00.000Z";
const FIRST_SAVE_AT = "2026-11-23T09:01:00.000Z";
const SAVED_ELSEWHERE_AT = "2026-11-23T09:05:00.000Z";
const TODAY = "2026-12-04T12:00:00.000Z";
const HER_START = "2026-12-13T08:00:00.000Z";
const PUBLISHED_AT = "2026-12-04T12:00:00.000Z";
const SIXTEENTH_DECEMBER = "2026-12-16T12:00:00.000Z";
const FOURTH_JANUARY = "2027-01-04T12:00:00.000Z";
const EIGHTH_JANUARY = "2027-01-08T12:00:00.000Z";
const TENTH_MARCH = "2027-03-10T12:00:00.000Z";
const STARTED_BLOCK_REASON = "A block that has started stays in the plan.";
const FAILED_SAVE_SENTENCE =
  "A connection or server problem is stopping your latest changes from saving. They’re still here, and saving keeps trying.";
const NOT_SAVED_IN_DIALOG =
  "A connection or server problem is stopping your latest changes from saving, so this version can’t be published yet. Saving keeps trying.";
const PUBLISH_DESCRIPTION =
  "The client sees this version as soon as you publish it.";
const PUBLISH_FAILED =
  "Publishing didn’t go through. Your draft is unchanged, so try again.";
const DISCARD_FAILED =
  "The draft wasn’t discarded and nothing changed. Try again.";

const CLIENT = {
  clientId: CLIENT_ID,
  firstName: "Jane",
  lastName: "Doe",
  gender: "female",
} as const;

const BLOCK_SETUP: BlockSetup = {
  splitShape: "full-body",
  trainingDays: 3,
  sessionMinutes: 60,
  dailySteps: 6000,
  language: "en",
};

function beginnerPlan() {
  let next = 0;

  return new ProgramSuggestions({
    libraryExercises: [],
    newId: () => `id-${(next += 1)}`,
  }).initialContent({ ...BLOCK_SETUP, level: "beginner" });
}

function draftView(
  overrides: Partial<Extract<ProgramDraftView, { state: "draft" }>> = {},
): ProgramDraftView {
  return {
    state: "draft",
    client: CLIENT,
    coachingEnded: false,
    level: "beginner",
    language: "en",
    versionNumber: 1,
    content: beginnerPlan(),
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

function nutritionFacts(
  known: Partial<
    Extract<ProgramDraftView, { state: "draft" }>["nutritionFacts"]
  >,
) {
  const view = draftView();
  if (view.state !== "draft") throw new Error("The view holds no draft");

  return { ...view.nutritionFacts, ...known };
}

function idsFrom(prefix: string): () => string {
  let next = 0;

  return () => `${prefix}-${(next += 1)}`;
}

type LaterDraft = Partial<
  Pick<
    Extract<ProgramDraftView, { state: "draft" }>,
    "content" | "libraryExercises"
  >
> & { dayOne?: string };

// Version 2 started from the beginner plan published at noon UTC on Friday
// 4 December 2026.
function laterDraft(
  now: string,
  { dayOne = PUBLISHED_AT, ...overrides }: LaterDraft = {},
): ProgramDraftView {
  return draftView({
    versionNumber: 2,
    now,
    publishedPlan: {
      versionNumber: 1,
      publishedAt: PUBLISHED_AT,
      dayOne,
      blocks: beginnerPlan().plan.blocks,
    },
    ...overrides,
  });
}

const BARBELL_SQUAT: LibraryExercise = {
  id: "barbell-squat",
  name: "Barbell Back Squat",
  type: "resistance",
  unit: "reps",
  perSide: false,
  pattern: "squat",
  role: "main-compound",
  primaryMuscles: ["Quadriceps"],
  secondaryMuscles: ["Glutes"],
  equipment: ["Barbell"],
  tags: [],
  cues: "Brace\nDrive through the floor",
  videoPath: null,
  archived: false,
};

const HIP_CIRCLES: LibraryExercise = {
  ...BARBELL_SQUAT,
  id: "hip-circles",
  name: "Hip Circles",
  type: "mobility",
  pattern: null,
  primaryMuscles: ["Hip flexors"],
  secondaryMuscles: [],
  equipment: [],
};

type SaveRequestBody = {
  level: string;
  language: string;
  updatedAt: string;
  content: {
    plan: { blocks: Block[] };
    nutrition?: ProgramContent["nutrition"];
  };
  guideTexts: unknown;
  changeNote: string;
};

// The beginner plan with every session holding an exercise and every cardio
// day naming one, so nothing refuses its publication.
function filledPlan() {
  const plan = beginnerPlan();

  return {
    ...plan,
    plan: {
      blocks: plan.plan.blocks.map((block) => ({
        ...block,
        sessions: block.sessions.map((session) => ({
          ...session,
          rows: [
            {
              id: `${session.id}-row`,
              exerciseId: BARBELL_SQUAT.id,
              slot: "A" as const,
              startSets: [
                {
                  id: `${session.id}-row-set`,
                  kind: "working" as const,
                  start: { reps: { min: 8, max: 10 }, rir: 2 },
                },
              ],
              restSeconds: 90,
              lastSetTechnique: "none" as const,
              substitutions: [],
              progression: { kind: "double" as const },
              cues: "",
              touched: [],
            },
          ],
        })),
        cardioSessions: block.cardioSessions.map((cardio) => ({
          ...cardio,
          segments: cardio.segments.map((segment) => ({
            ...segment,
            exerciseId: "treadmill",
          })),
        })),
      })),
    },
  };
}

function withEasyCardio(block: Block): Block {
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

const server = setupServer();
let router: ReturnType<typeof createMemoryRouter>;
const saveRequests: SaveRequestBody[] = [];
const requestLog: string[] = [];
let storedView: ProgramDraftView = draftView();
let builderRedirect: string | null = null;
let builderOpenings = 0;
let latestFormReads = 0;
let recordedOpenings = 0;

const LATEST_FORM_NAME = "Latest check-in form";

const LATEST_FORM: ClientLatestCheckInFormView = {
  state: "form",
  formId: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  sentAt: "2026-12-08T16:42:00.000Z",
  answers: {
    overallFeeling: 4,
    energy: 3,
    sleep: 5,
    sessionsDone: 3,
    wentWell: "Every session done.",
    wasHard: "Early mornings.",
    pain: true,
    painWhere: "Left knee",
    painWhen: "Going down stairs",
    nutritionEase: 2,
    nutritionComment: null,
    anythingElse: null,
  },
  files: [
    { id: "pdf-1", kind: "pdf", name: "log-week-10.pdf", sizeBytes: 2_516_582 },
  ],
};

function answerLatestForm(view: ClientLatestCheckInFormView) {
  server.use(
    http.get(`*${coachLatestCheckInFormPath(CLIENT_ID)}`, () => {
      latestFormReads += 1;

      return HttpResponse.json(view);
    }),
    http.post(`*/${COACH_CHECK_IN_FORM_OPENING_API_ROUTE}`, () => {
      recordedOpenings += 1;

      return HttpResponse.json({ status: "recorded" });
    }),
  );
}

function answerSaves(answer: () => Response | Promise<Response>) {
  server.use(
    http.put(`*${programDraftSavePath(CLIENT_ID)}`, async ({ request }) => {
      saveRequests.push((await request.json()) as SaveRequestBody);
      requestLog.push("save");

      return answer();
    }),
  );
}

type PublishRequestBody = { updatedAt: string; timeZone: string };

const publishRequests: PublishRequestBody[] = [];

function answerPublish(answer: () => Response | Promise<Response>) {
  server.use(
    http.post(`*${programPublicationPath(CLIENT_ID)}`, async ({ request }) => {
      publishRequests.push((await request.json()) as PublishRequestBody);
      requestLog.push("publish");

      return answer();
    }),
  );
}

function answerDiscard(answer: () => Response | Promise<Response>) {
  server.use(
    http.post(`*${programDraftDiscardPath(CLIENT_ID)}`, () => {
      requestLog.push("discard");

      return answer();
    }),
  );
}

function refused(error: string) {
  return () => HttpResponse.json({ error }, { status: 409 });
}

function heldUntil(answer: () => Response) {
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });

  return {
    answer: async () => {
      await released;

      return answer();
    },
    release,
  };
}

function savedAt(updatedAt: string) {
  return () => HttpResponse.json({ status: "saved", updatedAt });
}

function failing() {
  return new HttpResponse(null, { status: 500 });
}

type Screen = "desktop" | "phone";

function stubScreen(shown: Screen) {
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: shown === "desktop" && media.includes("min-width"),
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

/** A desktop window the coach can narrow to a phone's width while the builder is open. */
function stubResizableScreen() {
  let shown: Screen = "desktop";
  const widthListeners = new Set<() => void>();
  vi.stubGlobal("matchMedia", (media: string) => ({
    get matches() {
      return shown === "desktop" && media.includes("min-width");
    },
    media,
    addEventListener: (_type: string, listener: () => void) => {
      widthListeners.add(listener);
    },
    removeEventListener: (_type: string, listener: () => void) => {
      widthListeners.delete(listener);
    },
  }));

  return {
    narrow: () =>
      act(() => {
        shown = "phone";
        widthListeners.forEach((listener) => listener());
      }),
  };
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => {};
  stubScreen("desktop");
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
  saveRequests.length = 0;
  publishRequests.length = 0;
  requestLog.length = 0;
  storedView = draftView();
  builderRedirect = null;
  builderOpenings = 0;
  latestFormReads = 0;
  recordedOpenings = 0;
});

afterEach(() => {
  cleanup();
  stubScreen("desktop");
  server.resetHandlers();
  vi.useRealTimers();
});

afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

describe("the program builder", () => {
  it("opens her draft on the plan overview under one heading, with the way back to her", async () => {
    // arrange, act
    await renderBuilder();

    // assert
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole("heading", { level: 1, name: "Overview" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Jane Doe · v1 draft")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to Jane Doe" }),
    ).toHaveAttribute("href", coachClientPath(CLIENT_ID));
    expect(
      screen.getByRole("main", { name: "Program editor" }),
    ).toBeInTheDocument();
  });

  it("says her coaching has ended on the draft line and still lets the coach edit", async () => {
    // arrange
    storedView = draftView({ coachingEnded: true });

    // act
    await renderBuilder();

    // assert
    expect(
      screen.getByText("Jane Doe · v1 draft · coaching ended"),
    ).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Level" })).toBeEnabled();
  });

  it("offers the setup when she has no program yet", async () => {
    // arrange
    storedView = { state: "no-program", client: CLIENT };

    // act
    await renderBuilder();

    // assert
    expect(
      screen.getByRole("heading", { name: "No program yet" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "There is no draft to edit yet. Set up the program to start its first version.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Set up program" }),
    ).toHaveAttribute("href", programSetupPath(CLIENT_ID));
  });

  it("opens a block from the section list, naming the place in the breadcrumb", async () => {
    // arrange
    const user = await renderBuilder();

    // act
    await user.click(
      within(sectionList()).getByRole("button", { name: /^2\s?Hypertrophy/ }),
    );

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Block 2 · Hypertrophy",
      }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole(
        "button",
        { name: "Overview" },
      ),
    ).toBeInTheDocument();
  });

  it("adds the proposed block at the end of the plan and opens it", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();

    // act
    await user.click(
      within(sectionList()).getByRole("button", { name: "Add block" }),
    );
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Add block",
      }),
    );

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Block 4 · Hypertrophy",
      }),
    ).toBeInTheDocument();
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Hypertrophy block added as block 4",
    );
  });
});

describe("Daily targets in the program builder", () => {
  const DAILY_TARGETS_HASH = "#daily-targets";

  it("opens Daily targets from the section list, naming the place Nutrition", async () => {
    // arrange
    const user = await renderBuilder();
    expect(
      within(sectionList()).getByRole("list", { name: "Nutrition" }),
    ).toContainElement(railEntry(/^Daily targets$/));

    // act
    await user.click(railEntry(/^Daily targets$/));

    // assert
    expect(
      await screen.findByRole("heading", { level: 1, name: "Nutrition" }),
    ).toBeInTheDocument();
    expect(router.state.location.hash).toBe(DAILY_TARGETS_HASH);
    expect(
      within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole(
        "button",
        { name: "Overview" },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Daily targets" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Nutrition · Jane Doe | Evoa");
    expect(railEntry(/^Daily targets$/)).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(railEntry(/^Overview/)).not.toHaveAttribute("aria-current");
  });

  it("opens Daily targets again after a reload at its address", async () => {
    // arrange, act
    await renderBuilder({ hash: DAILY_TARGETS_HASH });

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Nutrition" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Daily targets" }),
    ).toBeInTheDocument();
  });

  it("shows her age, height and weight, with a dash for a missing one", async () => {
    // arrange
    storedView = draftView({
      nutritionFacts: nutritionFacts({ heightCm: 180, weightKg: null }),
    });

    // act
    await renderBuilder({ hash: DAILY_TARGETS_HASH });

    // assert
    expect(screen.getByText("34 years")).toBeInTheDocument();
    expect(screen.getByText("180 cm")).toBeInTheDocument();
    expect(screen.getByText("— kg")).toBeInTheDocument();
    expect(screen.getByText("Weight not known")).toBeInTheDocument();
    expect(screen.queryByText("Height not known")).not.toBeInTheDocument();
  });

  it("saves her targets with the draft", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = draftView({
      nutritionFacts: nutritionFacts({
        activityLevel: "Active",
        heightCm: 180,
        weightKg: 70.6,
      }),
    });
    const user = await renderBuilder({ hash: DAILY_TARGETS_HASH });

    // act
    await user.type(
      screen.getByRole("textbox", { name: "Daily calories" }),
      "2100",
    );
    await user.tab();
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() =>
      expect(draftLine()).toHaveTextContent("Jane Doe · v1 draft · Saved"),
    );
    expect(
      saveRequests.map((request) => request.content.nutrition?.dailyTargets),
    ).toEqual([
      expect.objectContaining({
        dailyCalories: 2100,
        facts: { ageYears: 34, heightCm: 180, weightKg: 70.6 },
      }),
    ]);
  });

  it("offers no nutrition place among the texts, and opens the overview texts from it", async () => {
    // arrange
    const user = await renderBuilder({ hash: DAILY_TARGETS_HASH });

    // act
    await user.click(screen.getByRole("tab", { name: "Texts" }));

    // assert
    expect(
      await screen.findByRole("heading", { level: 1, name: "Overview" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Texts · Overview · Jane Doe | Evoa");
    expect(railEntry(/^Overview/)).toHaveAttribute("aria-current", "true");
    expect(
      within(sectionList()).queryByRole("button", { name: "Daily targets" }),
    ).not.toBeInTheDocument();
    expect(
      within(sectionList()).queryByText("Nutrition"),
    ).not.toBeInTheDocument();
  });

  it("closes the section list on a phone once Daily targets is chosen", async () => {
    // arrange
    stubScreen("phone");
    const user = await renderBuilder();
    await user.click(screen.getByRole("button", { name: "Program sections" }));
    const outline = await screen.findByRole("dialog", {
      name: "Program outline",
    });

    // act
    await user.click(
      within(outline).getByRole("button", { name: "Daily targets" }),
    );

    // assert
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Program outline" }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Nutrition" }),
    ).toBeInTheDocument();
  });
});

describe("the coach's own formulas in the program builder", () => {
  const DAILY_TARGETS_HASH = "#daily-targets";
  const PHONE_WIDTH = 390;
  const OTHER_CLIENT_ID = "8c2d7b1f-0e64-4f0a-b7d5-2f9e6a3c4b12";
  const STRENGTH_CLIENTS: OwnFormulaView = {
    id: "9d5b3c1e-52f7-4c56-8f0e-6d2a7b9e4c02",
    name: "Strength clients",
    weightMultiplier: 10,
    heightMultiplier: 6,
    ageMultiplier: -4,
    constant: -150,
  };
  const { id: STRENGTH_ID, ...STRENGTH_DRAFT } = STRENGTH_CLIENTS;
  const STRENGTH_COPY = { formulaId: STRENGTH_ID, ...STRENGTH_DRAFT };
  const HER_FACTS = nutritionFacts({
    activityLevel: "Active",
    heightCm: 180,
    weightKg: 70.6,
  });

  function storeFormulas(ownFormulas: OwnFormulaView[]) {
    if (storedView.state !== "draft") throw new Error("No draft is stored");
    storedView = { ...structuredClone(storedView), ownFormulas };
  }

  function answerFormulaSaves() {
    server.use(
      http.post(
        `*${TRAINING_PROGRAMS_API_PATHS.ownFormulas}`,
        async ({ request }) => {
          const draft = (await request.json()) as OwnFormulaRequest;
          const formula = { ...draft, id: STRENGTH_ID };
          storeFormulas([formula]);

          return HttpResponse.json({ status: "saved", formula });
        },
      ),
      http.put(
        `*${TRAINING_PROGRAMS_API_PATHS.ownFormula}`,
        async ({ params, request }) => {
          const draft = (await request.json()) as OwnFormulaRequest;
          const formula = { ...draft, id: String(params.formulaId) };
          storeFormulas([formula]);

          return HttpResponse.json({ status: "saved", formula });
        },
      ),
    );
  }

  function field(name: string): HTMLElement {
    return screen.getByRole("textbox", { name });
  }

  function savedTargets() {
    return saveRequests.map(({ content }) => content.nutrition?.dailyTargets);
  }

  async function openNewFormula(
    user: ReturnType<typeof userEvent.setup>,
  ): Promise<HTMLElement> {
    await chooseFormulaOption(user, "New formula");

    return screen.findByRole("dialog", { name: "New formula" });
  }

  async function createStrengthFormula(
    user: ReturnType<typeof userEvent.setup>,
  ) {
    const openings = builderOpenings;
    await openNewFormula(user);
    await user.type(field("Formula name"), "Strength clients");
    await user.type(field("Weight (kg) ×"), "10");
    await user.type(field("Height (cm) ×"), "6");
    await user.type(field("Age (years) ×"), "-4");
    await user.type(field("Constant"), "-150");
    await user.click(screen.getByRole("button", { name: "Save and use" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(builderOpenings).toBe(openings + 1));
  }

  beforeEach(() => {
    storedView = draftView({ nutritionFacts: HER_FACTS });
    answerSaves(savedAt(FIRST_SAVE_AT));
    answerFormulaSaves();
  });

  it("keeps an unsaved activity when a new formula is saved and used, and saves both", async () => {
    // arrange
    const user = await renderBuilder({ hash: DAILY_TARGETS_HASH });
    await chooseOption(user, "Activity", "Mostly sitting × 1.2");

    // act
    await createStrengthFormula(user);

    // assert
    expect(
      screen.getByRole("combobox", { name: "Activity" }),
    ).toHaveTextContent("Mostly sitting × 1.2");
    expect(formulaSelect()).toHaveTextContent("Strength clients");
    await waitFor(() =>
      expect(formulaSelect()).not.toHaveAccessibleDescription(),
    );
    await advance(SAVE_DELAY_MS);
    await waitFor(() =>
      expect(savedTargets().at(-1)).toMatchObject({
        activityLevel: "Mostly sitting",
        ownFormula: STRENGTH_COPY,
        restingRateKcal: 1500,
      }),
    );
  });

  it("offers a formula created on her draft when another client's draft is opened", async () => {
    // arrange
    const user = await renderBuilder({ hash: DAILY_TARGETS_HASH });
    await createStrengthFormula(user);
    await advance(SAVE_DELAY_MS);
    await waitFor(() =>
      expect(savedTargets().at(-1)?.ownFormula).toEqual(STRENGTH_COPY),
    );
    storedView = draftView({
      client: {
        clientId: OTHER_CLIENT_ID,
        firstName: "Ana",
        lastName: "Pop",
        gender: "female",
      },
      nutritionFacts: HER_FACTS,
      ownFormulas: [STRENGTH_CLIENTS],
    });

    // act
    await act(() => router.navigate(`/coach/clients/${OTHER_CLIENT_ID}`));
    await act(() =>
      router.navigate(
        `${programBuilderPath(OTHER_CLIENT_ID)}${DAILY_TARGETS_HASH}`,
      ),
    );

    // assert
    expect(await screen.findByText(/^Ana Pop · v1 draft/)).toBeInTheDocument();
    expect(formulaSelect()).toHaveTextContent("Mifflin-St Jeor (recommended)");
    await user.click(formulaSelect());
    expect(
      await screen.findByRole("option", { name: "Strength clients" }),
    ).toBeInTheDocument();
  });

  it("keeps an unsaved adjustment and the draft's copy when the formula is edited", async () => {
    // arrange
    const calculation = new DailyTargetsCalculation({
      ...HER_FACTS,
      gender: CLIENT.gender,
    });
    storedView = draftView({
      content: {
        ...beginnerPlan(),
        nutrition: {
          dailyTargets: calculation.withOwnFormula(
            calculation.shown(undefined),
            STRENGTH_COPY,
          ),
        },
      },
      nutritionFacts: HER_FACTS,
      ownFormulas: [STRENGTH_CLIENTS],
    });
    const user = await renderBuilder({ hash: DAILY_TARGETS_HASH });
    await user.type(field("Adjustment"), "10");
    await user.tab();

    // act
    await chooseFormulaOption(user, "Manage formulas");
    await user.click(
      await screen.findByRole("button", { name: "Edit Strength clients" }),
    );
    await user.clear(field("Constant"));
    await user.type(field("Constant"), "-100");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("10 × weight + 6 × height − 4 × age − 100");
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    // assert
    expect(field("Adjustment")).toHaveValue("10");
    expect(formulaSelect()).toHaveAccessibleDescription(
      "Changed since you chose it",
    );
    await advance(SAVE_DELAY_MS);
    await waitFor(() => expect(saveRequests).not.toHaveLength(0));
    for (const targets of savedTargets()) {
      expect(targets).toMatchObject({
        adjustmentPercent: -10,
        ownFormula: STRENGTH_COPY,
        restingRateKcal: 1500,
      });
    }
  });

  it("creates and uses a formula from the phone's section list", async () => {
    // arrange
    stubMatchMedia((query) => matchesNarrowerThan(query, PHONE_WIDTH));
    const user = await renderBuilder();
    await user.click(screen.getByRole("button", { name: "Program sections" }));
    const outline = await screen.findByRole("dialog", {
      name: "Program outline",
    });
    await user.click(
      within(outline).getByRole("button", { name: "Daily targets" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Program outline" }),
      ).not.toBeInTheDocument(),
    );

    // act
    const sheet = await openNewFormula(user);

    // assert
    expect(within(sheet).getByTestId("sheet-handle")).toBeInTheDocument();

    // act
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(sheet).not.toBeInTheDocument());
    await createStrengthFormula(user);

    // assert
    expect(formulaSelect()).toHaveTextContent("Strength clients");
    await advance(SAVE_DELAY_MS);
    await waitFor(() =>
      expect(savedTargets().at(-1)?.ownFormula).toEqual(STRENGTH_COPY),
    );
  });
});

describe("a new weight in the program builder", () => {
  const DAILY_TARGETS_HASH = "#daily-targets";
  const FACTS_IN_USE = nutritionFacts({
    activityLevel: "Active",
    heightCm: 180,
    weightKg: 70.6,
  });

  function savedNutrition() {
    return saveRequests.at(-1)?.content.nutrition;
  }

  beforeEach(() => {
    const calculation = new DailyTargetsCalculation({
      ...FACTS_IN_USE,
      gender: CLIENT.gender,
    });
    storedView = draftView({
      content: {
        ...beginnerPlan(),
        nutrition: {
          dailyTargets: calculation.withAdjustment(
            calculation.shown(undefined),
            -10,
          ),
        },
      },
      nutritionFacts: {
        ...FACTS_IN_USE,
        weightKg: 68.1,
        weightRecordedAt: "2026-11-22T08:00:00.000Z",
      },
    });
    answerSaves(savedAt(FIRST_SAVE_AT));
  });

  it("saves the suggested targets she takes", async () => {
    // arrange
    const user = await renderBuilder({ hash: DAILY_TARGETS_HASH });
    await user.click(
      screen.getByRole("button", { name: "See suggested targets" }),
    );

    // act
    await user.click(
      await screen.findByRole("button", { name: "Use suggested targets" }),
    );
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() =>
      expect(savedNutrition()?.dailyTargets).toMatchObject({
        adjustmentPercent: -10,
        dailyCalories: 2057,
        facts: { ageYears: 34, heightCm: 180, weightKg: 68.1 },
      }),
    );
    expect(
      screen.queryByRole("group", { name: "New weight" }),
    ).not.toBeInTheDocument();
  });

  it("saves the weight she dismisses and stops suggesting targets for it", async () => {
    // arrange
    const user = await renderBuilder({ hash: DAILY_TARGETS_HASH });

    // act
    await user.click(
      screen.getByRole("button", { name: "Dismiss suggested targets" }),
    );
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() =>
      expect(savedNutrition()?.dismissedWeight).toEqual({
        recordedAt: "2026-11-22T08:00:00.000Z",
        weightKg: 68.1,
      }),
    );
    expect(
      screen.queryByRole("group", { name: "New weight" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Nutrition" }),
    ).toHaveFocus();
  });

  it("gives way to the changed-elsewhere dialog when a save under way is refused while its dialog is open", async () => {
    // arrange
    answerSaves(refused("changed-elsewhere"));
    const user = await renderBuilder({ hash: DAILY_TARGETS_HASH });
    await enterShare(user, "Protein", "35");
    await enterShare(user, "Carbs", "35");
    await user.click(
      screen.getByRole("button", { name: "See suggested targets" }),
    );
    await screen.findByRole("dialog", { name: "New weight" });

    // act
    await advance(SAVE_DELAY_MS);

    // assert
    expect(
      await screen.findByRole("alertdialog", {
        name: "This draft changed elsewhere",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { hidden: true, name: "New weight" }),
    ).not.toBeInTheDocument();
  });
});

describe("the week refit in the program builder", () => {
  const DAILY_TARGETS_HASH = "#daily-targets";
  const FACTS_IN_USE = nutritionFacts({
    activityLevel: "Active",
    heightCm: 180,
    weightKg: 70.6,
  });
  const NEWER_WEIGHT = {
    weightKg: 68.1,
    weightRecordedAt: "2026-11-22T08:00:00.000Z",
  };
  const APPLE: PlacedFood = {
    id: "item-apple",
    kind: "food",
    foodId: "apple",
    name: "Apple",
    icon: "fruit",
    grams: 200,
    per100g: { kcal: 48, protein: 0, carb: 12, fat: 0 },
  };
  const WEEK = weekHolding(APPLE);
  const REFITTED_WEEK = weekHolding({ ...APPLE, grams: 197 });

  function weekHolding(food: PlacedFood): MealPlan {
    return {
      meals: [
        { id: "meal-1", name: "Breakfast", time: "08:00" },
        { id: "meal-2", name: "Dinner", time: "19:00" },
      ],
      filledMeals: [{ day: "mon", mealId: "meal-1", items: [food] }],
    };
  }

  function storeDraft(
    nutrition: Pick<
      NonNullable<ProgramContent["nutrition"]>,
      "mealPlan" | "refitFromCalories"
    >,
    latest: Partial<typeof NEWER_WEIGHT> = {},
  ) {
    const calculation = new DailyTargetsCalculation({
      ...FACTS_IN_USE,
      gender: CLIENT.gender,
    });
    storedView = draftView({
      content: {
        ...beginnerPlan(),
        nutrition: {
          ...nutrition,
          dailyTargets: calculation.withAdjustment(
            calculation.shown(undefined),
            -10,
          ),
        },
      },
      nutritionFacts: { ...FACTS_IN_USE, ...latest },
    });
  }

  function offer(): HTMLElement | null {
    return screen.queryByRole("group", { name: "Daily calories changed" });
  }

  function refitButton(): HTMLElement {
    return screen.getByRole("button", { name: "Refit the week" });
  }

  function undoButton(): HTMLElement {
    return screen.getByRole("button", { name: "Undo" });
  }

  function savedNutritions() {
    return saveRequests.map((request) => request.content.nutrition);
  }

  async function saves(count: number) {
    await advance(SAVE_DELAY_MS);
    await waitFor(() => expect(saveRequests).toHaveLength(count));
  }

  beforeEach(() => {
    answerSaves(savedAt(FIRST_SAVE_AT));
  });

  it("is offered on Daily targets and on the Meal plan once the daily calories changed", async () => {
    // arrange
    storeDraft({ mealPlan: WEEK, refitFromCalories: 2160 });

    // act
    const user = await renderBuilder({ hash: DAILY_TARGETS_HASH });
    const onDailyTargets = offer()?.textContent;
    await user.click(railEntry(/^Meal plan$/));
    await screen.findByRole("heading", { level: 2, name: "Meal plan" });

    // assert
    expect(onDailyTargets).toContain("2,160 to 2,093 kcal");
    expect(offer()).toHaveTextContent("2,160 to 2,093 kcal");
    expect(refitButton()).toBeInTheDocument();
  });

  it("is offered on neither page while the week is fitted to the daily calories", async () => {
    // arrange
    storeDraft({ mealPlan: WEEK });

    // act
    const user = await renderBuilder({ hash: DAILY_TARGETS_HASH });
    const onDailyTargets = offer();
    await user.click(railEntry(/^Meal plan$/));
    await screen.findByRole("heading", { level: 2, name: "Meal plan" });

    // assert
    expect(onDailyTargets).toBeNull();
    expect(offer()).toBeNull();
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("says a warning and the offer together when she types daily calories that bring both", async () => {
    // arrange
    storeDraft({ mealPlan: WEEK });
    const user = await renderBuilder({ hash: DAILY_TARGETS_HASH });
    const dailyCalories = screen.getByRole("textbox", {
      name: "Daily calories",
    });

    // act
    await user.clear(dailyCalories);
    await user.type(dailyCalories, "1200");
    await user.tab();

    // assert
    const said = await screen.findByText(/ Refit the week offered$/);
    expect(said).toHaveRole("status");
    expect(said).toHaveTextContent(/resting rate\. Refit the week offered$/);
    expect(offer()).toHaveTextContent("2,093 to 1,200 kcal");
  });

  it("takes the suggested targets, refits the week and undoes it, by keyboard alone", async () => {
    // arrange
    storeDraft({ mealPlan: WEEK }, NEWER_WEIGHT);
    const user = await renderBuilder({ hash: DAILY_TARGETS_HASH });
    screen.getByRole("heading", { level: 1, name: "Nutrition" }).focus();

    // act
    await tabTo(
      user,
      screen.getByRole("button", { name: "See suggested targets" }),
    );
    await user.keyboard("{Enter}");
    await tabTo(
      user,
      await screen.findByRole("button", { name: "Use suggested targets" }),
    );
    await user.keyboard("{Enter}");
    await waitFor(() => expect(refitButton()).toHaveFocus());
    const saidOnceTaken = await screen.findByText(
      "Suggested targets in use. Refit the week offered",
    );
    await saves(1);
    await user.keyboard("{Enter}");
    await tabTo(
      user,
      await screen.findByRole("button", { name: "Refit all 7 days" }),
    );
    await user.keyboard("{Enter}");
    await waitFor(() => expect(undoButton()).toHaveFocus());
    await saves(2);
    await user.keyboard("{Enter}");
    await saves(3);

    // assert
    expect(refitButton()).toHaveFocus();
    expect(saidOnceTaken).toHaveRole("status");
    const [taken, refitted, undone] = savedNutritions();
    expect(taken).toMatchObject({
      dailyTargets: { dailyCalories: 2057 },
      mealPlan: WEEK,
      refitFromCalories: 2093,
    });
    expect(refitted?.mealPlan).toEqual(REFITTED_WEEK);
    expect(refitted).not.toHaveProperty("refitFromCalories");
    expect(undone).toEqual(taken);
  });

  it("can be undone from Daily targets after the week was refitted on the Meal plan", async () => {
    // arrange
    storeDraft({ mealPlan: WEEK, refitFromCalories: 2160 });
    const user = await renderBuilder({ hash: "#meal-plan" });
    await user.click(refitButton());
    await user.click(
      await screen.findByRole("button", { name: "Refit all 7 days" }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("group", { name: "Week refitted" }),
      ).toHaveTextContent("Week refitted to 2,093 kcal"),
    );
    await user.click(railEntry(/^Daily targets$/));
    await screen.findByRole("heading", { level: 2, name: "Daily targets" });

    // act
    await user.click(undoButton());
    await saves(1);

    // assert
    expect(savedNutritions()[0]).toMatchObject({
      mealPlan: WEEK,
      refitFromCalories: 2160,
    });
    expect(offer()).toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: "Week refitted" }),
    ).not.toBeInTheDocument();
  });

  it("can no longer be undone once she changes anything else in the meal plan", async () => {
    // arrange
    storeDraft({ mealPlan: WEEK, refitFromCalories: 2160 });
    const user = await renderBuilder({ hash: "#meal-plan" });
    await user.click(refitButton());
    await user.click(
      await screen.findByRole("button", { name: "Refit all 7 days" }),
    );
    await waitFor(() => expect(undoButton()).toHaveFocus());
    await user.click(screen.getByRole("button", { name: "Meals & times" }));

    // act
    await user.click(
      await screen.findByRole("button", { name: "Remove Dinner" }),
    );
    await saves(1);

    // assert
    expect(
      screen.queryByRole("group", { name: "Week refitted" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("Refit can no longer be undone. Dinner removed"),
    ).toHaveRole("status");
    const refittedFrom2160 = weekHolding({ ...APPLE, grams: 194 });
    expect(savedNutritions()[0]?.mealPlan).toEqual({
      ...refittedFrom2160,
      meals: refittedFrom2160.meals.slice(0, 1),
    });
  });

  it("says that it can no longer be undone inside the Meals & times drawer, which hides the page on a phone", async () => {
    // arrange
    stubScreen("phone");
    storeDraft({ mealPlan: WEEK, refitFromCalories: 2160 });
    const user = await renderBuilder({ hash: "#meal-plan" });
    await user.click(refitButton());
    await user.click(
      await screen.findByRole("button", { name: "Refit all 7 days" }),
    );
    await waitFor(() => expect(undoButton()).toHaveFocus());
    await user.click(screen.getByRole("button", { name: "Meals & times" }));
    const drawer = await screen.findByRole("dialog", {
      name: "Meals & times",
    });

    // act
    await user.click(
      within(drawer).getByRole("button", { name: "Remove Dinner" }),
    );
    await saves(1);

    // assert
    expect(
      within(drawer).getByText("Refit can no longer be undone. Dinner removed"),
    ).toHaveRole("status");
    expect(
      screen.queryByRole("group", { name: "Week refitted" }),
    ).not.toBeInTheDocument();
  });

  it("gives way to the changed-elsewhere dialog when a save under way is refused while its dialog is open", async () => {
    // arrange
    answerSaves(refused("changed-elsewhere"));
    storeDraft({ mealPlan: WEEK, refitFromCalories: 2160 });
    const user = await renderBuilder({ hash: DAILY_TARGETS_HASH });
    await enterShare(user, "Protein", "35");
    await enterShare(user, "Carbs", "35");
    await user.click(refitButton());
    await screen.findByRole("dialog", { name: "Refit the week" });

    // act
    await advance(SAVE_DELAY_MS);

    // assert
    expect(
      await screen.findByRole("alertdialog", {
        name: "This draft changed elsewhere",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { hidden: true, name: "Refit the week" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { hidden: true, name: "Refit the week" }),
    ).not.toBeInTheDocument();
  });
});

describe("the Meal plan in the program builder", () => {
  const MEAL_PLAN_HASH = "#meal-plan";
  const HER_HABITS: MealHabits = {
    mainMeals: 3,
    snacks: 1,
    firstMeal: "7-to-9",
    lastMeal: "18-to-20",
  };
  const STORED_MEALS: MealPlan = {
    meals: [
      { id: "meal-1", name: "Brunch", time: "10:15" },
      { id: "meal-2", name: "Supper", time: "18:45" },
    ],
  };

  function mealHeaders(): (string | null)[] {
    return screen
      .getAllByRole("columnheader", { name: /\d{2}:\d{2}$/ })
      .map((header) => header.textContent);
  }

  it("opens the Meal plan from the section list", async () => {
    // arrange
    const user = await renderBuilder();
    expect(
      within(sectionList()).getByRole("list", { name: "Nutrition" }),
    ).toContainElement(railEntry(/^Meal plan$/));

    // act
    await user.click(railEntry(/^Meal plan$/));

    // assert
    expect(
      await screen.findByRole("heading", { level: 1, name: "Nutrition" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Meal plan" }),
    ).toBeInTheDocument();
    expect(router.state.location.hash).toBe(MEAL_PLAN_HASH);
    expect(
      within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole(
        "button",
        { name: "Overview" },
      ),
    ).toBeInTheDocument();
    expect(document.title).toBe("Nutrition · Jane Doe | Evoa");
    expect(railEntry(/^Meal plan$/)).toHaveAttribute("aria-current", "true");
    expect(railEntry(/^Daily targets$/)).not.toHaveAttribute("aria-current");
  });

  it("opens on the Meal plan when the address names it", async () => {
    // arrange, act
    await renderBuilder({ hash: MEAL_PLAN_HASH });

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Nutrition" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Meal plan" }),
    ).toBeInTheDocument();
  });

  it("starts from her habits", async () => {
    // arrange
    storedView = draftView({
      nutritionFacts: nutritionFacts({ mealHabits: HER_HABITS }),
    });

    // act
    await renderBuilder({ hash: MEAL_PLAN_HASH });

    // assert
    expect(mealHeaders()).toEqual([
      "Breakfast 08:00",
      "Lunch 13:30",
      "Snack 16:30",
      "Dinner 19:00",
    ]);
  });

  it("starts with breakfast, lunch and dinner without approved answers", async () => {
    // arrange
    storedView = draftView({
      nutritionFacts: nutritionFacts({ mealHabits: null }),
    });

    // act
    await renderBuilder({ hash: MEAL_PLAN_HASH });

    // assert
    expect(mealHeaders()).toEqual([
      "Breakfast 08:00",
      "Lunch 12:30",
      "Dinner 19:30",
    ]);
  });

  it("shows the stored meals and not the suggestion", async () => {
    // arrange
    storedView = draftView({
      content: { ...beginnerPlan(), nutrition: { mealPlan: STORED_MEALS } },
      nutritionFacts: nutritionFacts({ mealHabits: HER_HABITS }),
    });

    // act
    await renderBuilder({ hash: MEAL_PLAN_HASH });

    // assert
    expect(mealHeaders()).toEqual(["Brunch 10:15", "Supper 18:45"]);
  });

  it("counts nothing worth a look with targets and suggested meals but nothing placed", async () => {
    // arrange
    const calculation = new DailyTargetsCalculation({
      ...nutritionFacts({}),
      gender: "female",
    });
    storedView = draftView({
      content: {
        ...filledPlan(),
        plan: { blocks: filledPlan().plan.blocks.map(withEasyCardio) },
        nutrition: {
          dailyTargets: calculation.withDailyCalories(
            calculation.shown(undefined),
            1850,
          ),
        },
      },
      nutritionFacts: nutritionFacts({ mealHabits: HER_HABITS }),
    });

    // act
    await renderBuilder({ hash: MEAL_PLAN_HASH });

    // assert
    expect(mealHeaders()).toHaveLength(4);
    expect(
      screen.queryByRole("button", {
        name: / (to fix before publishing|worth a look)$/,
      }),
    ).not.toBeInTheDocument();
  });

  it("saves nothing when the Meal plan is only opened", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();

    // act
    await user.click(railEntry(/^Meal plan$/));
    await screen.findByRole("heading", { level: 2, name: "Meal plan" });
    await advance(SAVE_DELAY_MS * 2);

    // assert
    expect(saveRequests).toEqual([]);
  });

  it("opens the Overview texts from the Meal plan", async () => {
    // arrange
    const user = await renderBuilder({ hash: MEAL_PLAN_HASH });

    // act
    await user.click(screen.getByRole("tab", { name: "Texts" }));

    // assert
    expect(
      await screen.findByRole("heading", { level: 1, name: "Overview" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Texts · Overview · Jane Doe | Evoa");
    expect(railEntry(/^Overview/)).toHaveAttribute("aria-current", "true");
    expect(
      within(sectionList()).queryByRole("button", { name: "Meal plan" }),
    ).not.toBeInTheDocument();
  });

  it("reaches the Meal plan from the phone's section list", async () => {
    // arrange
    stubScreen("phone");
    const user = await renderBuilder();
    await user.click(screen.getByRole("button", { name: "Program sections" }));
    const outline = await screen.findByRole("dialog", {
      name: "Program outline",
    });

    // act
    await user.click(
      within(outline).getByRole("button", { name: "Meal plan" }),
    );

    // assert
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Program outline" }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Meal plan" }),
    ).toBeInTheDocument();
  });

  it("keeps the stored meals when daily targets change", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = draftView({
      content: { ...beginnerPlan(), nutrition: { mealPlan: STORED_MEALS } },
    });
    const user = await renderBuilder({ hash: "#daily-targets" });

    // act
    await user.type(
      screen.getByRole("textbox", { name: "Daily calories" }),
      "2100",
    );
    await user.tab();
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    expect(saveRequests[0].content.nutrition).toEqual({
      dailyTargets: expect.objectContaining({ dailyCalories: 2100 }),
      mealPlan: STORED_MEALS,
    });
  });

  describe("the cycle phases in the draft", () => {
    const STORED_TARGETS = new DailyTargetsCalculation({
      ...nutritionFacts({}),
      gender: "female",
    });
    const STORED_NUTRITION = {
      dailyTargets: STORED_TARGETS.withDailyCalories(
        STORED_TARGETS.shown(undefined),
        2160,
      ),
      mealPlan: STORED_MEALS,
    };

    async function renderDailyTargets() {
      answerSaves(savedAt(FIRST_SAVE_AT));
      storedView = draftView({
        content: { ...beginnerPlan(), nutrition: STORED_NUTRITION },
        cycle: {
          cycleMode: "adapted",
          lastPeriodStart: "2026-11-09",
          cycleLengthDays: 28,
          today: "2026-11-23",
        },
      });

      return renderBuilder({ hash: "#daily-targets" });
    }

    it("saves a phase's calories beside the untouched targets and meals", async () => {
      // arrange
      const user = await renderDailyTargets();
      const luteal = screen.getByRole("textbox", {
        name: "Luteal, calories to add or remove",
      });

      // act
      await user.clear(luteal);
      await user.type(luteal, "180");
      await user.tab();
      await advance(SAVE_DELAY_MS);

      // assert
      await waitFor(() => expect(saveRequests).toHaveLength(1));
      expect(saveRequests[0].content.nutrition).toEqual({
        ...STORED_NUTRITION,
        cyclePhases: {
          calorieChanges: {
            menstrual: 0,
            follicular: 0,
            ovulatory: 0,
            luteal: 180,
          },
        },
      });
    });

    it("saves a corrected cycle beside the untouched targets and meals", async () => {
      // arrange
      const user = await renderDailyTargets();
      await user.click(
        screen.getByRole("button", { name: /^Last period · 9 Nov 2026/ }),
      );
      const length = await screen.findByRole("textbox", {
        name: "Cycle length (days)",
      });

      // act
      await user.clear(length);
      await user.type(length, "30{Enter}");
      await advance(SAVE_DELAY_MS);

      // assert
      await waitFor(() => expect(saveRequests).toHaveLength(1));
      expect(saveRequests[0].content.nutrition).toEqual({
        ...STORED_NUTRITION,
        cyclePhases: {
          calorieChanges: {
            menstrual: 0,
            follicular: 0,
            ovulatory: 0,
            luteal: 0,
          },
          correctedCycle: {
            lastPeriodStart: "2026-11-09",
            cycleLengthDays: 30,
          },
        },
      });
    });

    it("sends no cycle phases when the card was never touched", async () => {
      // arrange
      const user = await renderDailyTargets();
      const calories = screen.getByRole("textbox", { name: "Daily calories" });

      // act
      await user.clear(calories);
      await user.type(calories, "2100");
      await user.tab();
      await advance(SAVE_DELAY_MS);

      // assert
      await waitFor(() => expect(saveRequests).toHaveLength(1));
      expect(saveRequests[0].content.nutrition).not.toHaveProperty(
        "cyclePhases",
      );
    });
  });

  describe("the Meals & times panel", () => {
    function mealsToggle(): HTMLElement {
      return screen.getByRole("button", { name: "Meals & times" });
    }

    function mealsPane(): HTMLElement | null {
      return screen.queryByRole("complementary", { name: "Meals & times" });
    }

    function lunchName(): HTMLElement {
      return screen.getByRole("textbox", { name: "Name of Lunch" });
    }

    async function openMeals() {
      const user = await renderBuilder({ hash: MEAL_PLAN_HASH });
      await user.click(mealsToggle());

      return user;
    }

    it("opens Meals & times beside the week and closes it again", async () => {
      // arrange
      const user = await renderBuilder({ hash: MEAL_PLAN_HASH });
      expect(mealsToggle()).toHaveAttribute("aria-expanded", "false");
      expect(mealsPane()).toBeNull();

      // act
      await user.click(mealsToggle());

      // assert
      expect(mealsToggle()).toHaveAttribute("aria-expanded", "true");
      expect(mealsPane()).toBeInTheDocument();
      expect(mealsToggle()).toHaveFocus();

      // act
      await user.click(screen.getByRole("button", { name: "Close" }));

      // assert
      expect(mealsPane()).toBeNull();
      expect(mealsToggle()).toHaveAttribute("aria-expanded", "false");
      expect(mealsToggle()).toHaveFocus();

      // act
      await user.click(mealsToggle());
      await user.click(mealsToggle());

      // assert
      expect(mealsPane()).toBeNull();
    });

    it("shows Meals & times on the Meal plan only", async () => {
      // arrange
      const user = await openMeals();

      // act
      await user.click(railEntry(/^Daily targets$/));

      // assert
      await screen.findByRole("heading", { level: 2, name: "Daily targets" });
      expect(mealsPane()).toBeNull();
    });

    it("saves the list with her first change", async () => {
      // arrange
      answerSaves(savedAt(FIRST_SAVE_AT));
      storedView = draftView({
        nutritionFacts: nutritionFacts({ mealHabits: HER_HABITS }),
      });
      const user = await openMeals();

      // act
      await user.clear(lunchName());
      await user.type(lunchName(), "Brunch{Enter}");
      await advance(SAVE_DELAY_MS);

      // assert
      await waitFor(() => expect(saveRequests).toHaveLength(1));
      expect(
        saveRequests[0].content.nutrition?.mealPlan?.meals.map(
          ({ name, time }) => `${name} ${time}`,
        ),
      ).toEqual([
        "Breakfast 08:00",
        "Brunch 13:30",
        "Snack 16:30",
        "Dinner 19:00",
      ]);
    });

    it("shows a change in the week at once", async () => {
      // arrange
      answerSaves(savedAt(FIRST_SAVE_AT));
      const user = await openMeals();

      // act
      await chooseOption(user, "Time of Breakfast", "13:00");

      // assert
      expect(mealHeaders()).toEqual([
        "Lunch 12:30",
        "Breakfast 13:00",
        "Dinner 19:30",
      ]);
    });

    it.each(["Close", "Meals & times"])(
      "saves a name typed just before the panel closes with %s",
      async (closingButton) => {
        // arrange
        answerSaves(savedAt(FIRST_SAVE_AT));
        const user = await openMeals();
        await user.type(lunchName(), "eon");

        // act
        await user.click(screen.getByRole("button", { name: closingButton }));
        await advance(SAVE_DELAY_MS);

        // assert
        expect(mealsPane()).toBeNull();
        await waitFor(() => expect(saveRequests).toHaveLength(1));
        expect(saveRequests[0].content.nutrition?.mealPlan?.meals[1].name).toBe(
          "Luncheon",
        );
      },
    );

    it("keeps her daily targets when meals change", async () => {
      // arrange
      answerSaves(savedAt(FIRST_SAVE_AT));
      const user = await renderBuilder({ hash: "#daily-targets" });
      await user.type(
        screen.getByRole("textbox", { name: "Daily calories" }),
        "2100",
      );
      await user.tab();
      await advance(SAVE_DELAY_MS);
      await waitFor(() => expect(saveRequests).toHaveLength(1));
      await user.click(railEntry(/^Meal plan$/));
      await user.click(
        await screen.findByRole("button", { name: "Meals & times" }),
      );

      // act
      await user.click(screen.getByRole("button", { name: "Remove Lunch" }));
      await advance(SAVE_DELAY_MS);

      // assert
      await waitFor(() => expect(saveRequests).toHaveLength(2));
      const { nutrition } = saveRequests[1].content;
      expect(nutrition?.dailyTargets).toEqual(
        saveRequests[0].content.nutrition?.dailyTargets,
      );
      expect(nutrition?.dailyTargets?.dailyCalories).toBe(2100);
      expect(nutrition?.mealPlan?.meals).toHaveLength(2);
    });

    it("gives the place beside the draft to one panel at a time", async () => {
      // arrange
      answerLatestForm(LATEST_FORM);
      const user = await openMeals();
      const formToggle = screen.getByRole("button", { name: LATEST_FORM_NAME });
      const formPane = () =>
        screen.queryByRole("complementary", { name: LATEST_FORM_NAME });

      // act
      await user.click(formToggle);

      // assert
      expect(formPane()).toBeInTheDocument();
      expect(mealsPane()).toBeNull();
      expect(mealsToggle()).toHaveAttribute("aria-expanded", "false");

      // act
      await user.click(formToggle);

      // assert
      expect(formPane()).toBeNull();
      expect(mealsPane()).toBeInTheDocument();
      expect(mealsToggle()).toHaveAttribute("aria-expanded", "true");

      // act
      await user.click(formToggle);
      await user.click(mealsToggle());

      // assert
      expect(formPane()).toBeNull();
      expect(mealsPane()).toBeInTheDocument();
      expect(mealsToggle()).toHaveAttribute("aria-expanded", "true");
    });

    it("opens Meals & times as a drawer on a small screen", async () => {
      // arrange
      stubScreen("phone");
      const user = await renderBuilder({ hash: MEAL_PLAN_HASH });
      const toggle = mealsToggle();

      // act
      await user.click(toggle);

      // assert
      const drawer = await screen.findByRole("dialog", {
        name: "Meals & times",
      });
      expect(within(drawer).getAllByRole("listitem")).toHaveLength(3);

      // act
      await user.click(within(drawer).getByRole("button", { name: "Close" }));

      // assert
      await waitFor(() => expect(toggle).toHaveFocus());
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  describe("the panel of a meal", () => {
    const FILLED_WEEK: MealPlan = {
      ...STORED_MEALS,
      filledMeals: [
        {
          day: "mon",
          mealId: "meal-1",
          items: [
            {
              id: "item-apple",
              kind: "food",
              foodId: "apple",
              name: "Apple",
              icon: "apple",
              grams: 100,
              per100g: { kcal: 48, protein: 0, carb: 12, fat: 0 },
            },
          ],
        },
      ],
    };

    function brunchCell(): HTMLElement {
      return screen.getByRole("button", { name: /^Monday, Brunch:/ });
    }

    function pane(name: string): HTMLElement | null {
      return screen.queryByRole("complementary", { name });
    }

    async function openBrunch() {
      storedView = draftView({
        content: { ...beginnerPlan(), nutrition: { mealPlan: FILLED_WEEK } },
      });
      const user = await renderBuilder({ hash: MEAL_PLAN_HASH });
      await user.click(brunchCell());

      return user;
    }

    it("saves the grams she changes and shows them in the week", async () => {
      // arrange
      answerSaves(savedAt(FIRST_SAVE_AT));
      const user = await openBrunch();
      const grams = screen.getByRole("textbox", { name: "Grams of Apple" });

      // act
      await user.clear(grams);
      await user.type(grams, "150");
      await advance(SAVE_DELAY_MS);

      // assert
      expect(brunchCell()).toHaveAccessibleName(
        "Monday, Brunch: Apple, 72 kcal",
      );
      await waitFor(() => expect(saveRequests).toHaveLength(1));
      expect(
        saveRequests[0].content.nutrition?.mealPlan?.filledMeals?.[0].items[0],
      ).toMatchObject({ foodId: "apple", grams: 150 });
    });

    it("says in a recipe's alternatives that the client was never asked about allergies", async () => {
      // arrange
      storedView = draftView({
        clientAllergens: { status: "not-asked" },
        content: {
          ...beginnerPlan(),
          nutrition: {
            mealPlan: {
              ...STORED_MEALS,
              filledMeals: [
                {
                  day: "mon",
                  mealId: "meal-1",
                  items: [
                    {
                      id: "item-soup",
                      kind: "recipe",
                      recipeId: "soup",
                      name: "Tomato soup",
                      icon: null,
                      prepMinutes: 5,
                      cookMinutes: 20,
                      instructions: "",
                      ingredients: [],
                    },
                  ],
                },
              ],
            },
          },
        },
      });
      const user = await renderBuilder({ hash: MEAL_PLAN_HASH });
      await user.click(brunchCell());

      // act
      await user.click(
        screen.getByRole("button", {
          name: "Suggest alternatives to Tomato soup",
        }),
      );

      // assert
      expect(
        screen.getByText(
          `${CLIENT.firstName} hasn't been asked about allergies yet, so recipes aren't checked against them.`,
        ),
      ).toBeVisible();
    });

    it("moves the focus to the meal's title on every opening", async () => {
      // arrange
      answerLatestForm(LATEST_FORM);
      const user = await openBrunch();
      expect(document.activeElement).toHaveTextContent(/^Monday · Brunch$/);

      // act
      await user.click(screen.getByRole("button", { name: "Next empty meal" }));

      // assert
      expect(document.activeElement).toHaveTextContent(/^Monday · Supper$/);

      // act
      await user.click(screen.getByRole("button", { name: LATEST_FORM_NAME }));
      await user.click(brunchCell());

      // assert
      expect(document.activeElement).toHaveTextContent(/^Monday · Brunch$/);

      // act
      await user.click(brunchCell());

      // assert
      expect(document.activeElement).toHaveTextContent(/^Monday · Brunch$/);
    });

    it("moves the focus to the title when the browser focuses the page and not the pressed cell", async () => {
      // arrange
      storedView = draftView({
        content: { ...beginnerPlan(), nutrition: { mealPlan: FILLED_WEEK } },
      });
      await renderBuilder({ hash: MEAL_PLAN_HASH });

      // act
      act(() => screen.getByRole("main").focus());
      fireEvent.click(brunchCell());

      // assert
      expect(document.activeElement).toHaveTextContent(/^Monday · Brunch$/);
    });

    it("shares its place with Meals & times and the check-in form", async () => {
      // arrange
      answerLatestForm(LATEST_FORM);
      const user = await openBrunch();
      const formToggle = screen.getByRole("button", { name: LATEST_FORM_NAME });
      expect(pane("Monday · Brunch")).toBeInTheDocument();
      expect(brunchCell()).toHaveAttribute("aria-current", "true");

      // act
      await user.click(formToggle);

      // assert
      expect(pane(LATEST_FORM_NAME)).toBeInTheDocument();
      expect(pane("Monday · Brunch")).toBeNull();
      expect(brunchCell()).not.toHaveAttribute("aria-current");

      // act
      await user.click(formToggle);

      // assert
      expect(pane("Monday · Brunch")).toBeInTheDocument();
      expect(formToggle).toHaveFocus();

      // act
      await user.click(screen.getByRole("button", { name: "Meals & times" }));

      // assert
      expect(pane("Meals & times")).toBeInTheDocument();
      expect(pane("Monday · Brunch")).toBeNull();

      // act
      await user.click(brunchCell());

      // assert
      expect(pane("Meals & times")).toBeNull();
      expect(pane("Monday · Brunch")).toBeInTheDocument();
    });

    it("saves a copied meal with the draft", async () => {
      // arrange
      answerSaves(savedAt(FIRST_SAVE_AT));
      const user = await openBrunch();
      await user.click(screen.getByRole("button", { name: "Copy meal" }));
      await user.click(screen.getByRole("checkbox", { name: "Tuesday" }));

      // act
      await user.click(
        screen.getByRole("button", { name: "Copy brunch to 1 day" }),
      );
      await advance(SAVE_DELAY_MS);

      // assert
      await waitFor(() => expect(saveRequests).toHaveLength(1));
      const filledMeals =
        saveRequests[0].content.nutrition?.mealPlan?.filledMeals ?? [];
      expect(filledMeals).toEqual(
        ["mon", "tue"].map((day) => ({
          day,
          mealId: "meal-1",
          items: [
            expect.objectContaining({
              foodId: "apple",
              name: "Apple",
              grams: 100,
            }),
          ],
        })),
      );
      const [original, copy] = filledMeals.map(({ items }) => items[0].id);
      expect(original).toBe("item-apple");
      expect(copy).not.toBe(original);
      expect(
        screen.getByRole("button", { name: /^Tuesday, Brunch/ }),
      ).toHaveAccessibleName("Tuesday, Brunch: Apple, 48 kcal");
    });

    it("saves a copied day with the draft", async () => {
      // arrange
      answerSaves(savedAt(FIRST_SAVE_AT));
      const [brunch] = FILLED_WEEK.filledMeals!;
      const [apple] = brunch.items;
      const supper = {
        day: "mon" as const,
        mealId: "meal-2",
        items: [{ ...apple, id: "item-supper-apple" }],
      };
      storedView = draftView({
        content: {
          ...beginnerPlan(),
          nutrition: {
            mealPlan: { ...FILLED_WEEK, filledMeals: [brunch, supper] },
          },
        },
      });
      const user = await renderBuilder({ hash: MEAL_PLAN_HASH });
      const copyMonday = () =>
        screen.getByRole("button", { name: "Copy Monday" });

      // act
      await user.click(copyMonday());

      // assert
      expect(pane("Copy Monday")).toBeInTheDocument();
      expect(document.activeElement).toHaveTextContent(/^Copy Monday$/);
      expect(copyMonday()).toHaveAttribute("aria-current", "true");

      // act
      await user.click(screen.getByRole("checkbox", { name: "Tuesday" }));
      await user.click(copyMonday());

      // assert
      expect(screen.getByRole("checkbox", { name: "Tuesday" })).toBeChecked();
      expect(document.activeElement).toHaveTextContent(/^Copy Monday$/);
      expect(document.activeElement).not.toBe(copyMonday());

      // act
      await user.click(
        screen.getByRole("button", { name: "Copy day to 1 day" }),
      );
      await advance(SAVE_DELAY_MS);

      // assert
      await waitFor(() => expect(saveRequests).toHaveLength(1));
      const filledMeals =
        saveRequests[0].content.nutrition?.mealPlan?.filledMeals ?? [];
      expect(filledMeals).toEqual([
        brunch,
        supper,
        ...[brunch, supper].map(({ mealId }) => ({
          day: "tue",
          mealId,
          items: [{ ...apple, id: expect.any(String) }],
        })),
      ]);
      const ids = filledMeals.flatMap(({ items }) => items.map(({ id }) => id));
      expect(new Set(ids).size).toBe(4);
      expect(copyMonday()).toHaveFocus();
      expect(copyMonday()).not.toHaveAttribute("aria-current");
    });

    it("moves the focus to the copy's title, in the drawer the meal was in", async () => {
      // arrange
      stubScreen("phone");
      const user = await openBrunch();
      const drawer = await screen.findByRole("dialog", {
        name: "Monday · Brunch",
      });

      // act
      await user.click(screen.getByRole("button", { name: "Copy meal" }));

      // assert
      expect(screen.getByRole("dialog", { name: "Copy Monday’s brunch" })).toBe(
        drawer,
      );
      expect(document.activeElement).toHaveTextContent(
        /^Copy Monday’s brunch$/,
      );
    });

    it("keeps the meal being copied marked in the week until its copy closes", async () => {
      // arrange
      const user = await openBrunch();
      const markedCells = () =>
        screen
          .getAllByRole("button", { name: /^\w+day, (Brunch|Supper)/ })
          .filter((cell) => cell.getAttribute("aria-current") === "true");

      // act
      await user.click(screen.getByRole("button", { name: "Copy meal" }));

      // assert
      expect(pane("Copy Monday’s brunch")).toBeInTheDocument();
      expect(markedCells()).toEqual([brunchCell()]);

      // act
      await user.click(
        within(pane("Copy Monday’s brunch")!).getByRole("button", {
          name: "Close",
        }),
      );

      // assert
      expect(markedCells()).toEqual([]);
      expect(brunchCell()).toHaveFocus();
    });

    it("gives the copy's place to the panel she opens next", async () => {
      // arrange
      const user = await openBrunch();
      const panels = () =>
        screen
          .getAllByRole("complementary")
          .filter((landmark) => landmark.hasAttribute("aria-labelledby"))
          .map(
            (panel) =>
              within(panel).getByRole("heading", { level: 2 }).textContent,
          );
      await user.click(screen.getByRole("button", { name: "Copy meal" }));
      expect(panels()).toEqual(["Copy Monday’s brunch"]);

      // act
      await user.click(screen.getByRole("button", { name: "Meals & times" }));

      // assert
      expect(panels()).toEqual(["Meals & times"]);

      // act
      await user.click(brunchCell());
      await user.click(screen.getByRole("button", { name: "Copy meal" }));

      // assert
      expect(panels()).toEqual(["Copy Monday’s brunch"]);

      // act
      await user.click(brunchCell());

      // assert
      expect(panels()).toEqual(["Monday · Brunch"]);
    });
  });

  describe("the week of a cycle phase", () => {
    const TARGETS = new DailyTargetsCalculation({
      ...nutritionFacts({}),
      gender: "female",
    });
    const APPLE: PlacedFood = {
      id: "item-apple",
      kind: "food",
      foodId: "apple",
      name: "Apple",
      icon: "apple",
      grams: 100,
      per100g: { kcal: 48, protein: 0, carb: 12, fat: 0 },
    };
    const LUTEAL_SNACK: PhaseExtra = {
      id: "extra-snack",
      phase: "luteal",
      name: "Extra snack",
      time: "21:00",
      items: [APPLE],
    };
    const ADAPTED_CYCLE = {
      cycleMode: "adapted",
      lastPeriodStart: "2026-11-09",
      cycleLengthDays: 28,
      today: "2026-11-23",
    } as const;
    const LUTEAL_WEEK = "Luteal +180 kcal";

    function phaseDraft({
      changes = { luteal: 180 },
      phaseExtras,
      cycleMode = "adapted",
    }: {
      changes?: Partial<PhaseCalorieChanges>;
      phaseExtras?: PhaseExtra[];
      cycleMode?: CycleMode;
    } = {}): ProgramDraftView {
      return draftView({
        content: {
          ...beginnerPlan(),
          nutrition: {
            dailyTargets: TARGETS.withDailyCalories(
              TARGETS.shown(undefined),
              2160,
            ),
            mealPlan: { ...STORED_MEALS, ...(phaseExtras && { phaseExtras }) },
            cyclePhases: {
              calorieChanges: { ...NO_CALORIE_CHANGES, ...changes },
            },
          },
        },
        cycle: { ...ADAPTED_CYCLE, cycleMode },
        nutritionLibrary: {
          foods: [
            {
              foodId: "apple",
              name: "Apple",
              category: "carb",
              icon: "fruit",
              ...APPLE.per100g,
              defaultPortionGrams: 100,
            },
          ],
          recipes: [],
          mealTimeTags: [],
        },
      });
    }

    function weekShown(): HTMLElement | null {
      return screen.queryByRole("combobox", { name: "Week shown" });
    }

    function extrasToggle(): HTMLElement {
      return screen.getByRole("button", { name: "Luteal extras" });
    }

    function pane(name: string): HTMLElement | null {
      return screen.queryByRole("complementary", { name });
    }

    function showWeek(user: ReturnType<typeof userEvent.setup>, week: string) {
      return chooseOption(user, "Week shown", week);
    }

    async function openLutealWeek(view = phaseDraft()) {
      storedView = view;
      const user = await renderBuilder({ hash: MEAL_PLAN_HASH });
      await showWeek(user, LUTEAL_WEEK);

      return user;
    }

    async function openLutealExtras(view = phaseDraft()) {
      const user = await openLutealWeek(view);
      await user.click(extrasToggle());

      return user;
    }

    it("shows the week of the phase she chooses, against its target", async () => {
      // arrange
      storedView = phaseDraft({ phaseExtras: [LUTEAL_SNACK] });
      const user = await renderBuilder({ hash: MEAL_PLAN_HASH });
      expect(weekShown()).toHaveTextContent("Base week");
      expect(screen.getByText("2,160")).toBeInTheDocument();

      // act
      await showWeek(user, LUTEAL_WEEK);

      // assert
      expect(weekShown()).toHaveTextContent(LUTEAL_WEEK);
      expect(screen.getByText("2,340")).toBeInTheDocument();
      expect(screen.getAllByText(/\+ Apple|^Apple$/)).toHaveLength(7);
      expect(
        screen.queryByRole("button", { name: /^Monday, Brunch/ }),
      ).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Meals & times" }),
      ).toBeNull();
      expect(extrasToggle()).toHaveAttribute("aria-expanded", "false");
    });

    it("closes an open meal when she chooses a phase, also once the base week is back", async () => {
      // arrange
      storedView = phaseDraft();
      const user = await renderBuilder({ hash: MEAL_PLAN_HASH });
      await user.click(screen.getByRole("button", { name: /^Monday, Brunch/ }));
      expect(pane("Monday · Brunch")).toBeInTheDocument();

      // act
      await showWeek(user, LUTEAL_WEEK);

      // assert
      expect(pane("Monday · Brunch")).toBeNull();

      // act
      await showWeek(user, "Base week");

      // assert
      expect(pane("Monday · Brunch")).toBeNull();
    });

    it("closes Meals & times when she chooses a phase, also once the base week is back", async () => {
      // arrange
      storedView = phaseDraft();
      const user = await renderBuilder({ hash: MEAL_PLAN_HASH });
      await user.click(screen.getByRole("button", { name: "Meals & times" }));
      expect(pane("Meals & times")).toBeInTheDocument();

      // act
      await showWeek(user, LUTEAL_WEEK);

      // assert
      expect(pane("Meals & times")).toBeNull();

      // act
      await showWeek(user, "Base week");

      // assert
      expect(pane("Meals & times")).toBeNull();
    });

    it("moves the focus to the extras' title on opening and back to their button on closing", async () => {
      // arrange
      const user = await openLutealWeek();

      // act
      await user.click(extrasToggle());

      // assert
      const extras = pane("Luteal extras");
      expect(extras).toBeInTheDocument();
      expect(extrasToggle()).toHaveAttribute("aria-expanded", "true");
      expect(extras).toContainElement(document.activeElement as HTMLElement);
      expect(document.activeElement).toHaveTextContent(/^Luteal extras$/);

      // act
      await user.click(within(extras!).getByRole("button", { name: "Close" }));

      // assert
      expect(pane("Luteal extras")).toBeNull();
      expect(extrasToggle()).toHaveAttribute("aria-expanded", "false");
      expect(extrasToggle()).toHaveFocus();
    });

    it("opens the extras as a drawer on a phone, with the same focus", async () => {
      // arrange
      stubScreen("phone");
      const user = await openLutealWeek();
      const toggle = extrasToggle();

      // act
      await user.click(toggle);

      // assert
      const drawer = await screen.findByRole("dialog", {
        name: "Luteal extras",
      });
      expect(drawer).toContainElement(document.activeElement as HTMLElement);
      expect(document.activeElement).toHaveTextContent(/^Luteal extras$/);

      // act
      await user.click(within(drawer).getByRole("button", { name: "Close" }));

      // assert
      await waitFor(() => expect(toggle).toHaveFocus());
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("saves an extra and its food with the draft", async () => {
      // arrange
      answerSaves(savedAt(FIRST_SAVE_AT));
      const user = await openLutealExtras();

      // act
      await user.click(screen.getByRole("button", { name: "Add extra" }));
      await user.click(
        screen.getByRole("button", {
          name: "Add recipe or food to Extra snack",
        }),
      );
      await user.click(screen.getByRole("tab", { name: "Foods" }));
      await user.click(screen.getByRole("button", { name: "Add Apple" }));
      await user.click(screen.getByRole("button", { name: "Add food" }));
      await advance(SAVE_DELAY_MS);

      // assert
      await waitFor(() => expect(saveRequests.length).toBeGreaterThan(0));
      expect(saveRequests.at(-1)?.content.nutrition?.mealPlan).toEqual({
        ...STORED_MEALS,
        phaseExtras: [
          {
            id: expect.any(String),
            phase: "luteal",
            name: "Extra snack",
            time: expect.any(String),
            items: [expect.objectContaining({ kind: "food", foodId: "apple" })],
          },
        ],
      });
    });

    it("can no longer undo a refit once she changes an extra, which the refit left as it was", async () => {
      // arrange
      answerSaves(savedAt(FIRST_SAVE_AT));
      const view = phaseDraft({ phaseExtras: [LUTEAL_SNACK] });
      if (view.state === "draft" && view.content.nutrition) {
        view.content.nutrition.refitFromCalories = 2400;
      }
      storedView = view;
      const user = await renderBuilder({ hash: MEAL_PLAN_HASH });
      await user.click(screen.getByRole("button", { name: "Refit the week" }));
      await user.click(
        await screen.findByRole("button", { name: "Refit all 7 days" }),
      );
      await showWeek(user, LUTEAL_WEEK);
      await user.click(extrasToggle());
      expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();

      // act
      await user.click(screen.getByRole("button", { name: "Add extra" }));
      await advance(SAVE_DELAY_MS);

      // assert
      expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
      expect(
        await screen.findByText(
          /^Refit can no longer be undone\. Extra snack added at /,
        ),
      ).toHaveRole("status");
      await waitFor(() => expect(saveRequests.length).toBeGreaterThan(0));
      expect(
        saveRequests.at(-1)?.content.nutrition?.mealPlan?.phaseExtras?.[0],
      ).toEqual(LUTEAL_SNACK);
    });

    it("closes the extras when she returns to the base week", async () => {
      // arrange
      const user = await openLutealExtras();

      // act
      await showWeek(user, "Base week");

      // assert
      expect(pane("Luteal extras")).toBeNull();
      expect(
        screen.getByRole("button", { name: "Meals & times" }),
      ).toBeInTheDocument();

      // act
      await showWeek(user, LUTEAL_WEEK);

      // assert
      expect(pane("Luteal extras")).toBeNull();
    });

    it("closes the extras when she goes straight to another phase", async () => {
      // arrange
      const user = await openLutealExtras(
        phaseDraft({ changes: { menstrual: 100, luteal: 180 } }),
      );
      expect(pane("Luteal extras")).toBeInTheDocument();

      // act
      await showWeek(user, "Menstrual +100 kcal");

      // assert
      expect(pane("Luteal extras")).toBeNull();
      expect(pane("Menstrual extras")).toBeNull();
      expect(
        screen.getByRole("button", { name: "Menstrual extras" }),
      ).toHaveAttribute("aria-expanded", "false");
    });

    it("gives the place beside the draft to the extras or the check-in form, one at a time", async () => {
      // arrange
      answerLatestForm(LATEST_FORM);
      const user = await openLutealExtras();
      const formToggle = screen.getByRole("button", { name: LATEST_FORM_NAME });

      // act
      await user.click(formToggle);

      // assert
      expect(pane(LATEST_FORM_NAME)).toBeInTheDocument();
      expect(pane("Luteal extras")).toBeNull();
      expect(extrasToggle()).toHaveAttribute("aria-expanded", "false");

      // act
      await user.click(formToggle);

      // assert
      expect(pane("Luteal extras")).toBeInTheDocument();
      expect(formToggle).toHaveFocus();

      // act
      await user.click(formToggle);
      await user.click(extrasToggle());

      // assert
      expect(pane(LATEST_FORM_NAME)).toBeNull();
      expect(pane("Luteal extras")).toBeInTheDocument();
      expect(document.activeElement).toHaveTextContent(/^Luteal extras$/);
    });

    it("opens the Meal plan on the base week each time", async () => {
      // arrange
      const user = await openLutealExtras();

      // act
      await user.click(railEntry(/^Daily targets$/));
      await screen.findByRole("heading", { level: 2, name: "Daily targets" });

      // assert
      expect(pane("Luteal extras")).toBeNull();

      // act
      await user.click(railEntry(/^Meal plan$/));

      // assert
      await screen.findByRole("heading", { level: 2, name: "Meal plan" });
      expect(weekShown()).toHaveTextContent("Base week");
      expect(pane("Luteal extras")).toBeNull();
    });

    it("offers no phase once none changes the calories, and keeps the extras in the draft", async () => {
      // arrange
      answerSaves(savedAt(FIRST_SAVE_AT));
      const user = await openLutealWeek(
        phaseDraft({ phaseExtras: [LUTEAL_SNACK] }),
      );
      await user.click(railEntry(/^Daily targets$/));
      const luteal = await screen.findByRole("textbox", {
        name: "Luteal, calories to add or remove",
      });

      // act
      await user.clear(luteal);
      await user.type(luteal, "0");
      await user.tab();
      await advance(SAVE_DELAY_MS);
      await user.click(railEntry(/^Meal plan$/));

      // assert
      await screen.findByRole("heading", { level: 2, name: "Meal plan" });
      expect(weekShown()).toBeNull();
      expect(screen.queryByText(/Apple/)).toBeNull();
      await waitFor(() => expect(saveRequests).toHaveLength(1));
      const { nutrition } = saveRequests[0].content;
      expect(nutrition?.cyclePhases?.calorieChanges.luteal).toBe(0);
      expect(nutrition?.mealPlan?.phaseExtras).toEqual([LUTEAL_SNACK]);
    });

    it("offers no phase to a client in general mode", async () => {
      // arrange
      storedView = phaseDraft({
        cycleMode: "general",
        phaseExtras: [LUTEAL_SNACK],
      });

      // act
      await renderBuilder({ hash: MEAL_PLAN_HASH });

      // assert
      expect(weekShown()).toBeNull();
      expect(screen.queryByText(/Apple/)).toBeNull();
      expect(
        screen.getByRole("button", { name: "Meals & times" }),
      ).toBeInTheDocument();
    });
  });
});

describe("focus and title as the plan changes", () => {
  it("moves focus to the place heading once the last block is removed and again after using the suggestion", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();
    for (const type of ["Foundation", "Hypertrophy"]) {
      await removeFirstBlock(user, type);
    }

    // act
    await removeFirstBlock(user, "Deload");

    // assert
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { level: 1, name: "Overview" }),
      ).toHaveFocus(),
    );

    // act
    await user.click(screen.getByRole("button", { name: "Use suggestion" }));

    // assert
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { level: 1, name: "Overview" }),
      ).toHaveFocus(),
    );
  });

  it("moves focus to the place heading once the open block is removed from its own menu", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();
    await user.click(
      within(sectionList()).getByRole("button", { name: /^3\s?Deload/ }),
    );

    // act
    screen.getByRole("button", { name: "Block actions" }).focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("menuitem", { name: "Remove block" });
    await user.keyboard("{End}{Enter}");
    const confirm = await screen.findByRole("button", { name: "Remove block" });
    confirm.focus();
    await user.keyboard("{Enter}");

    // assert
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { level: 1, name: "Overview" }),
      ).toHaveFocus(),
    );
  });

  it("titles the page after the place, also for a block added in this visit", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();

    // act
    await user.click(
      within(sectionList()).getByRole("button", { name: "Add block" }),
    );
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Add block",
      }),
    );

    // assert
    await waitFor(() =>
      expect(document.title).toBe("Block 4 · Hypertrophy · Jane Doe | Evoa"),
    );
  });
});

describe("saving the draft as she works", () => {
  it("says it is saving from the first change and saved once the whole draft is sent with the copy's marker", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();

    // act
    await chooseLevel(user, "Intermediate");

    // assert
    expect(draftLine()).toHaveTextContent("Jane Doe · v1 draft · Saving…");
    await advance(SAVE_DELAY_MS);
    await waitFor(() =>
      expect(draftLine()).toHaveTextContent("Jane Doe · v1 draft · Saved"),
    );
    expect(saveRequests).toEqual([
      expect.objectContaining({
        level: "intermediate",
        language: "en",
        updatedAt: OPENED_AT,
      }),
    ]);
  });

  it("sends the draft's guide texts and change note as they were with a Structure edit", async () => {
    // arrange
    storedView = draftView({
      guideTexts: { warmUp: "Mine", noWeight: "" },
      changeNote: "Why",
    });
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();

    // act
    await chooseLevel(user, "Intermediate");
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    expect(saveRequests[0]).toMatchObject({
      guideTexts: { warmUp: "Mine", noWeight: "" },
      changeNote: "Why",
    });
  });

  it("says saved once the change is sent when strict mode replays the builder's effects, as in development", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder({ reactStrictMode: true });

    // act
    await chooseLevel(user, "Intermediate");
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() =>
      expect(draftLine()).toHaveTextContent("Jane Doe · v1 draft · Saved"),
    );
  });

  it("sends the next save with the marker the last save answered", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();
    await chooseLevel(user, "Intermediate");
    await advance(SAVE_DELAY_MS);
    await waitFor(() => expect(draftLine()).toHaveTextContent("Saved"));

    // act
    await chooseLanguage(user, "Romanian");
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(2));
    expect(saveRequests[1]).toMatchObject({
      language: "ro",
      updatedAt: FIRST_SAVE_AT,
    });
  });

  it("keeps a change that failed to save on screen, says so once, and tries again by itself", async () => {
    // arrange
    answerSaves(failing);
    const user = await renderBuilder();

    // act
    await chooseLevel(user, "Advanced");
    await advance(SAVE_DELAY_MS);

    // assert
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(FAILED_SAVE_SENTENCE);
    expect(draftLine()).toHaveTextContent(/^Jane Doe · v1 draft$/);
    expect(screen.getByRole("combobox", { name: "Level" })).toHaveTextContent(
      "Advanced",
    );

    answerSaves(savedAt(FIRST_SAVE_AT));
    await advance(RETRY_INTERVAL_MS);
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
    );
    expect(draftLine()).toHaveTextContent("· Saved");
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "All changes saved.",
      ),
    );
  });

  it("tries again at once on Try again now, and says when it is still not saved", async () => {
    // arrange
    answerSaves(failing);
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");
    await advance(SAVE_DELAY_MS);
    await screen.findByRole("alert");
    const sentBefore = saveRequests.length;

    // act
    await user.click(screen.getByRole("button", { name: "Try again now" }));

    // assert
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Still not saved."),
    );
    expect(saveRequests).toHaveLength(sentBefore + 1);
    expect(
      screen.getByRole("button", { name: "Try again now" }),
    ).toBeInTheDocument();
  });

  it("recovers on Try again now, removing the failure and moving focus to the place heading", async () => {
    // arrange
    answerSaves(failing);
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");
    await advance(SAVE_DELAY_MS);
    await screen.findByRole("alert");
    answerSaves(savedAt(FIRST_SAVE_AT));

    // act
    await user.click(screen.getByRole("button", { name: "Try again now" }));

    // assert
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "All changes saved.",
      ),
    );
  });

  it("treats a save sent back to sign in as not saved", async () => {
    // arrange
    answerSaves(
      () =>
        new HttpResponse(null, {
          status: 302,
          headers: { Location: "/sign-in" },
        }),
    );
    const user = await renderBuilder();

    // act
    await chooseLevel(user, "Advanced");
    await advance(SAVE_DELAY_MS);

    // assert
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(draftLine()).toHaveTextContent(/^Jane Doe · v1 draft$/);
  });

  it("marks nothing on the draft line while the failed-save alert shows: while trying again, after another failure and after a newer change, then says saved once a save lands", async () => {
    // arrange
    answerSaves(failing);
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");
    await advance(SAVE_DELAY_MS);
    await screen.findByRole("alert");
    const retry = heldUntil(failing);
    answerSaves(retry.answer);

    // act
    await user.click(screen.getByRole("button", { name: "Try again now" }));

    // assert
    expect(
      await screen.findByRole("button", { name: "Trying again…" }),
    ).toBeInTheDocument();
    expect(draftLine()).toHaveTextContent(/^Jane Doe · v1 draft$/);

    // act
    retry.release();

    // assert
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Still not saved."),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(FAILED_SAVE_SENTENCE);
    expect(draftLine()).toHaveTextContent(/^Jane Doe · v1 draft$/);

    // act
    await chooseLanguage(user, "Romanian");

    // assert
    expect(draftLine()).toHaveTextContent(/^Jane Doe · v1 draft$/);

    // act
    answerSaves(savedAt(FIRST_SAVE_AT));
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
    );
    expect(draftLine()).toHaveTextContent("Jane Doe · v1 draft · Saved");
  });
});

describe("a draft that changed elsewhere", () => {
  it("locks the builder behind a dialog whose only way on is Reload, which shows the newer draft", async () => {
    // arrange
    answerSaves(() =>
      HttpResponse.json({ error: "changed-elsewhere" }, { status: 409 }),
    );
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");

    // act
    await advance(SAVE_DELAY_MS);

    // assert
    const dialog = await screen.findByRole("alertdialog", {
      name: "This draft changed elsewhere",
    });
    expect(dialog).toHaveAccessibleDescription(
      "It was saved from another tab or device after you opened it here, so what you changed just now wasn’t saved. Reload to see the newer draft.",
    );
    expect(within(dialog).getAllByRole("button")).toHaveLength(1);
    expect(
      within(dialog).getByRole("button", { name: "Reload" }),
    ).toHaveFocus();
    expect(draftLine()).toHaveTextContent("· Changed elsewhere");

    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    storedView = draftView({
      level: "intermediate",
      updatedAt: SAVED_ELSEWHERE_AT,
    });
    await user.click(within(dialog).getByRole("button", { name: "Reload" }));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("combobox", { name: "Level" })).toHaveTextContent(
      "Intermediate",
    );
    expect(draftLine()).toHaveTextContent(/^Jane Doe · v1 draft$/);
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  });

  it("saves the next change over the newer draft's marker once reloaded", async () => {
    // arrange
    answerSaves(() =>
      HttpResponse.json({ error: "changed-elsewhere" }, { status: 409 }),
    );
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");
    await advance(SAVE_DELAY_MS);
    storedView = draftView({ updatedAt: SAVED_ELSEWHERE_AT });
    await user.click(await screen.findByRole("button", { name: "Reload" }));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    answerSaves(savedAt(FIRST_SAVE_AT));

    // act
    await chooseLevel(user, "Intermediate");
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(draftLine()).toHaveTextContent("· Saved"));
    expect(saveRequests.at(-1)).toMatchObject({
      level: "intermediate",
      updatedAt: SAVED_ELSEWHERE_AT,
    });
  });

  it("counts what the reloaded draft lists once she reloads", async () => {
    // arrange
    storedView = draftView({ content: filledPlan() });
    answerSaves(() =>
      HttpResponse.json({ error: "changed-elsewhere" }, { status: 409 }),
    );
    const user = await renderBuilder();
    await chooseLevel(user, "Intermediate");
    await advance(SAVE_DELAY_MS);
    const dialog = await screen.findByRole("alertdialog", {
      name: "This draft changed elsewhere",
    });
    expect(draftReviewCount()).toHaveAccessibleName("1 thing worth a look");
    storedView = draftView({
      content: filledPlan(),
      level: "advanced",
      updatedAt: SAVED_ELSEWHERE_AT,
    });

    // act
    await user.click(within(dialog).getByRole("button", { name: "Reload" }));

    // assert
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(draftReviewCount()).toHaveAccessibleName("2 things worth a look");
  });
});

describe("leaving with unsaved changes", () => {
  it("waits for a save in flight and then leaves without asking", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");

    // act
    await user.click(screen.getByRole("link", { name: "Back to Jane Doe" }));

    // assert
    expect(
      await screen.findByRole("heading", { name: "Client page" }),
    ).toBeInTheDocument();
    expect(saveRequests).toEqual([
      expect.objectContaining({ level: "advanced" }),
    ]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks before leaving once a save failed, and Keep editing returns to the link she used", async () => {
    // arrange
    answerSaves(failing);
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");
    await advance(SAVE_DELAY_MS);
    await screen.findByRole("alert");
    const back = screen.getByRole("link", { name: "Back to Jane Doe" });

    // act
    await user.click(back);

    // assert
    const dialog = await screen.findByRole("dialog", {
      name: "Unsaved changes",
    });
    expect(dialog).toHaveAccessibleDescription(
      "Your latest changes aren’t saved yet. If you leave now, they’re lost.",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Keep editing" }),
    );
    await waitFor(() => expect(back).toHaveFocus());
    expect(
      screen.queryByRole("heading", { name: "Client page" }),
    ).not.toBeInTheDocument();
  });

  it("leaves without another save attempt on Leave without saving", async () => {
    // arrange
    answerSaves(failing);
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");
    await advance(SAVE_DELAY_MS);
    await screen.findByRole("alert");
    await user.click(screen.getByRole("link", { name: "Back to Jane Doe" }));
    const sentBefore = saveRequests.length;

    // act
    await user.click(
      await screen.findByRole("button", { name: "Leave without saving" }),
    );

    // assert
    expect(
      await screen.findByRole("heading", { name: "Client page" }),
    ).toBeInTheDocument();
    expect(saveRequests).toHaveLength(sentBefore);
  });

  it("still sends a change queued for saving when she leaves by the browser history", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");

    // act
    await act(() => router.navigate(`/coach/clients/${CLIENT_ID}`));

    // assert
    expect(
      await screen.findByRole("heading", { name: "Client page" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(saveRequests).toEqual([
        expect.objectContaining({ level: "advanced" }),
      ]),
    );
  });

  it("opens her draft again only once the change sent on leaving by the browser history has landed", async () => {
    // arrange
    const save = heldUntil(() => {
      storedView = draftView({ level: "advanced", updatedAt: FIRST_SAVE_AT });

      return HttpResponse.json({ status: "saved", updatedAt: FIRST_SAVE_AT });
    });
    answerSaves(save.answer);
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");
    await act(() => router.navigate(`/coach/clients/${CLIENT_ID}`));
    await waitFor(() => expect(saveRequests).toHaveLength(1));

    // act
    const reopening = router.navigate(programBuilderPath(CLIENT_ID));
    await waitFor(() => expect(builderOpenings).toBe(2));
    save.release();
    await act(() => reopening);

    // assert
    expect(
      await screen.findByRole("combobox", { name: "Level" }),
    ).toHaveTextContent("Advanced");
  });

  it("warns on closing the tab only while a change is unsent", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();
    const untouched = unloadIsHeld();

    // act
    await chooseLevel(user, "Advanced");
    const whileSaving = unloadIsHeld();
    await advance(SAVE_DELAY_MS);
    await waitFor(() => expect(draftLine()).toHaveTextContent("· Saved"));
    const onceSaved = unloadIsHeld();

    // assert
    expect([untouched, whileSaving, onceSaved]).toEqual([false, true, false]);
  });
});

describe.each([
  { list: "Review the draft", opener: { name: /worth a look$/ } },
  { list: "Publish version 1", opener: { name: "Publish" } },
])("the allergies warning chosen under $list", ({ list, opener }) => {
  const NOT_ASKED = "Jane has not been asked about allergies.";

  beforeEach(() => {
    storedView = draftView({
      content: {
        ...filledPlan(),
        nutrition: {
          mealPlan: {
            meals: [{ id: "lunch", name: "Lunch", time: "13:00" }],
            filledMeals: [
              {
                day: "tue",
                mealId: "lunch",
                items: [
                  {
                    id: "item-tahini",
                    kind: "food",
                    foodId: "tahini",
                    name: "Tahini",
                    icon: "apple",
                    grams: 100,
                    per100g: { kcal: 595, protein: 17, carb: 21, fat: 54 },
                  },
                ],
              },
            ],
          },
        },
      },
    });
  });

  async function openList(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole("button", opener));

    return screen.findByRole("dialog", { name: list });
  }

  async function findWarning(
    user: ReturnType<typeof userEvent.setup>,
  ): Promise<HTMLElement> {
    return within(await openList(user)).getByRole("link", { name: NOT_ASKED });
  }

  function address(): string {
    const { pathname, hash } = router.state.location;

    return `${pathname}${hash}`;
  }

  it("is a link to her food allergens that closes the list and opens them", async () => {
    // arrange
    const user = await renderBuilder();
    const warning = await findWarning(user);
    expect(warning).toHaveAttribute(
      "href",
      coachClientFoodAllergensPath(CLIENT_ID),
    );

    // act
    await user.click(warning);

    // assert
    expect(
      await screen.findByRole("heading", { name: "Profile page" }),
    ).toBeInTheDocument();
    expect(address()).toBe(coachClientFoodAllergensPath(CLIENT_ID));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(saveRequests).toEqual([]);
  });

  it("closes the list, saves the draft and only then opens her food allergens", async () => {
    // arrange
    const save = heldUntil(savedAt(FIRST_SAVE_AT));
    answerSaves(save.answer);
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");

    // act
    await user.click(await findWarning(user));

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(address()).toBe(programBuilderPath(CLIENT_ID));

    // act
    save.release();

    // assert
    expect(
      await screen.findByRole("heading", { name: "Profile page" }),
    ).toBeInTheDocument();
    expect(address()).toBe(coachClientFoodAllergensPath(CLIENT_ID));
    expect(saveRequests).toEqual([
      expect.objectContaining({ level: "advanced" }),
    ]);
  });

  it.each([
    { when: "fails as she leaves", failedBefore: false },
    { when: "had failed already", failedBefore: true },
  ])(
    "asks alone when the save $when, and Keep editing returns to the place heading",
    async ({ failedBefore }) => {
      // arrange
      answerSaves(failing);
      const user = await renderBuilder();
      await chooseLevel(user, "Advanced");
      if (failedBefore) {
        await advance(SAVE_DELAY_MS);
        await screen.findByRole("alert");
      }

      // act
      await user.click(await findWarning(user));

      // assert
      const asking = await screen.findByRole("dialog", {
        name: "Unsaved changes",
      });
      expect(screen.getAllByRole("dialog", { hidden: true })).toEqual([asking]);

      // act
      await user.click(
        within(asking).getByRole("button", { name: "Keep editing" }),
      );

      // assert
      await waitFor(() =>
        expect(screen.getByRole("heading", { level: 1 })).toHaveFocus(),
      );
      expect(address()).toBe(programBuilderPath(CLIENT_ID));
    },
  );

  it("stays in the builder with the list open when the link opens in a new tab", async () => {
    // arrange
    const user = await renderBuilder();
    const warning = await findWarning(user);

    // act
    const opensHere = !fireEvent.click(warning, { metaKey: true });

    // assert
    expect(opensHere).toBe(false);
    expect(screen.getByRole("dialog", { name: list })).toBeInTheDocument();
    expect(address()).toBe(programBuilderPath(CLIENT_ID));
  });
});

describe("the Sets panel in the builder", () => {
  function draftWithSquats() {
    return draftView({
      content: filledPlan(),
      libraryExercises: [BARBELL_SQUAT],
      libraryEquipment: ["Barbell"],
    });
  }

  async function openSquatWeek(
    user: ReturnType<typeof userEvent.setup>,
    week: number,
  ): Promise<HTMLElement> {
    await openHypertrophyBlock(user);
    const [squat] = screen.getAllByRole("article", {
      name: "A Barbell Back Squat",
    });
    await user.click(
      within(squat).getByRole("button", {
        name: /^Sets\s*for Barbell Back Squat$/,
      }),
    );
    await user.click(
      within(squat).getByRole("button", {
        name: new RegExp(`^Week ${week}\\b`),
      }),
    );

    return within(squat).getByRole("textbox", {
      name: `Week ${week} set 1 weight in kg`,
    });
  }

  function typedWeights(request: SaveRequestBody): number[] {
    return savedBlocks(request)
      .flatMap((block) => block.sessions)
      .flatMap((session) => session.rows)
      .flatMap((row) => Object.values(row.weekChanges ?? {}))
      .flatMap((changes) => Object.values(changes?.typed ?? {}))
      .flatMap((typed) =>
        typed?.weightKg === undefined ? [] : [typed.weightKg],
      );
  }

  it("saves a change made in the Sets panel as any other change of the draft", async () => {
    // arrange
    storedView = draftWithSquats();
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();
    const weight = await openSquatWeek(user, 7);

    // act
    await user.type(weight, "60");
    await user.tab();
    const lineBeforeSave = draftLine().textContent;
    await advance(SAVE_DELAY_MS);

    // assert
    expect(lineBeforeSave).toContain("· Saving…");
    await waitFor(() => expect(draftLine()).toHaveTextContent("· Saved"));
    const [hypertrophy] = savedBlocks(saveRequests.at(-1)!).slice(1);
    const changed = hypertrophy.sessions
      .flatMap((session) => session.rows)
      .find((row) => row.weekChanges);
    expect(changed?.weekChanges).toEqual({
      3: { typed: { [changed!.startSets[0].id]: { weightKg: 60 } } },
    });
  });

  it("opens the reload dialog when a change made in the Sets panel finds the draft changed elsewhere", async () => {
    // arrange
    storedView = draftWithSquats();
    answerSaves(refused("changed-elsewhere"));
    const user = await renderBuilder();
    const weight = await openSquatWeek(user, 7);

    // act
    await user.type(weight, "60");
    await user.tab();
    await advance(SAVE_DELAY_MS);

    // assert
    expect(
      await screen.findByRole("alertdialog", {
        name: "This draft changed elsewhere",
      }),
    ).toBeInTheDocument();
  });

  it("keeps a value typed in the Sets panel in its field when its save fails", async () => {
    // arrange
    storedView = draftWithSquats();
    answerSaves(failing);
    const user = await renderBuilder();
    const weight = await openSquatWeek(user, 7);

    // act
    await user.type(weight, "60");
    await user.tab();
    await advance(SAVE_DELAY_MS);

    // assert
    expect(await screen.findByRole("alert")).toHaveTextContent(
      FAILED_SAVE_SENTENCE,
    );
    expect(weight).toHaveValue("60");
  });

  it("warns before the page closes while a set field holds text she has not left", async () => {
    // arrange
    storedView = draftWithSquats();
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();
    const weight = await openSquatWeek(user, 6);

    // act
    await user.type(weight, "60");
    const whileTyping = unloadIsHeld();
    await user.tab();
    await advance(SAVE_DELAY_MS);
    await waitFor(() => expect(draftLine()).toHaveTextContent("· Saved"));

    // assert
    expect(whileTyping).toBe(true);
    expect(typedWeights(saveRequests.at(-1)!)).toEqual([60]);
    expect(unloadIsHeld()).toBe(false);
  });

  it("does not warn while a set field only shows text it refused", async () => {
    // arrange
    storedView = draftWithSquats();
    const user = await renderBuilder();
    const weight = await openSquatWeek(user, 6);

    // act
    await user.type(weight, "abc");
    await user.tab();
    const whileRefused = unloadIsHeld();
    await user.type(weight, "d");

    // assert
    expect(
      screen.getByText("Use a weight in kg, or leave it empty"),
    ).toBeInTheDocument();
    expect(whileRefused).toBe(false);
    expect(unloadIsHeld()).toBe(true);
  });

  it("does not warn while a set field shows text it refused on Enter", async () => {
    // arrange
    storedView = draftWithSquats();
    const user = await renderBuilder();
    const weight = await openSquatWeek(user, 6);

    // act
    await user.type(weight, "abc{Enter}");
    const whileRefused = unloadIsHeld();
    const refusedProblem = screen.queryByText(
      "Use a weight in kg, or leave it empty",
    );
    await user.type(weight, "d");

    // assert
    expect(refusedProblem).toBeInTheDocument();
    expect(weight).toHaveFocus();
    expect(whileRefused).toBe(false);
    expect(unloadIsHeld()).toBe(true);
  });

  it("saves a value she typed before a link takes her out of the builder", async () => {
    // arrange
    storedView = draftWithSquats();
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();
    const weight = await openSquatWeek(user, 7);
    await user.type(weight, "60");

    // act
    await user.click(screen.getByRole("link", { name: "Back to Jane Doe" }));

    // assert
    expect(
      await screen.findByRole("heading", { name: "Client page" }),
    ).toBeInTheDocument();
    expect(saveRequests).toHaveLength(1);
    expect(typedWeights(saveRequests[0])).toEqual([60]);
  });
});

describe("the exercise library beside an open block", () => {
  it("shows beside an open block and collapses and returns from the top bar", async () => {
    // arrange
    storedView = draftView({
      libraryExercises: [BARBELL_SQUAT],
      libraryEquipment: ["Barbell"],
    });
    const user = await renderBuilder();
    expect(
      screen.queryByRole("button", { name: "Exercise library" }),
    ).not.toBeInTheDocument();

    // act
    await openHypertrophyBlock(user);

    // assert
    const toggle = screen.getByRole("button", { name: "Exercise library" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("complementary", { name: "Exercise library" }),
    ).toBeInTheDocument();

    // act
    await user.click(toggle);

    // assert
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.queryByRole("complementary", { name: "Exercise library" }),
    ).not.toBeInTheDocument();

    // act
    await user.click(toggle);

    // assert
    expect(
      screen.getByRole("complementary", { name: "Exercise library" }),
    ).toBeInTheDocument();
  });

  it("opens from the draft actions menu as a drawer on a phone", async () => {
    // arrange
    stubScreen("phone");
    storedView = draftView({
      libraryExercises: [BARBELL_SQUAT],
      libraryEquipment: ["Barbell"],
    });
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    expect(
      screen.queryByRole("dialog", { name: "Exercise library" }),
    ).not.toBeInTheDocument();

    // act
    await user.click(screen.getByRole("button", { name: "Draft actions" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "Exercise library" }),
    );

    // assert
    expect(
      await screen.findByRole("dialog", { name: "Exercise library" }),
    ).toBeInTheDocument();
  });

  it("adds an exercise to the open session from the phone drawer, saving it with the autosave", async () => {
    // arrange
    stubScreen("phone");
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = draftView({
      libraryExercises: [BARBELL_SQUAT],
      libraryEquipment: ["Barbell"],
    });
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    await user.click(screen.getByRole("button", { name: "Draft actions" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "Exercise library" }),
    );
    const drawer = await screen.findByRole("dialog", {
      name: "Exercise library",
    });

    // act
    await user.click(
      within(drawer).getByRole("button", { name: "Add Barbell Back Squat" }),
    );
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    const [hypertrophy] = savedBlocks(saveRequests[0]).filter(
      (block) => block.type === "hypertrophy",
    );
    expect(sessionsHolding(hypertrophy, BARBELL_SQUAT.id)).toEqual([
      firstListedSession(hypertrophy).id,
    ]);
  });

  it("adds an exercise to the open session of a wide screen's pane, leaving the pane open", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = draftView({
      libraryExercises: [BARBELL_SQUAT],
      libraryEquipment: ["Barbell"],
    });
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    const pane = screen.getByRole("complementary", {
      name: "Exercise library",
    });

    // act
    await user.click(
      within(pane).getByRole("button", { name: "Add Barbell Back Squat" }),
    );
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    const [hypertrophy] = savedBlocks(saveRequests[0]).filter(
      (block) => block.type === "hypertrophy",
    );
    expect(sessionsHolding(hypertrophy, BARBELL_SQUAT.id)).toEqual([
      firstListedSession(hypertrophy).id,
    ]);
    expect(
      screen.getByRole("complementary", { name: "Exercise library" }),
    ).toBeInTheDocument();
  });
});

describe("the exercise library opened from a place in the open session", () => {
  it("adds to that place, announcing where, and leaves the pane open on a wide screen", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = draftView({
      libraryExercises: [BARBELL_SQUAT, HIP_CIRCLES],
      libraryEquipment: ["Barbell"],
    });
    const user = await renderBuilder();
    await openHypertrophyBlock(user);

    // act
    await user.click(
      screen.getByRole("button", { name: "Add exercise to warm-up" }),
    );
    const pane = screen.getByRole("complementary", {
      name: "Exercise library",
    });
    await user.click(
      within(pane).getByRole("button", { name: "Add Hip Circles" }),
    );
    const announced = (await screen.findByText(/^Hip Circles added to/))
      .textContent;
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    const [hypertrophy] = savedBlocks(saveRequests[0]).filter(
      (block) => block.type === "hypertrophy",
    );
    const openSession = firstListedSession(hypertrophy);
    expect(openSession.warmUp.items.map((item) => item.exerciseId)).toEqual([
      HIP_CIRCLES.id,
    ]);
    expect(announced).toBe(
      `Hip Circles added to ${openSession.name} · Warm-up`,
    );
    expect(pane).toBeInTheDocument();
  });

  it("says why an exercise already in the warm-up was not added, and keeps one of it", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = draftView({
      libraryExercises: [BARBELL_SQUAT, HIP_CIRCLES],
      libraryEquipment: ["Barbell"],
    });
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    await user.click(
      screen.getByRole("button", { name: "Add exercise to warm-up" }),
    );
    const pane = screen.getByRole("complementary", {
      name: "Exercise library",
    });
    await user.click(
      within(pane).getByRole("button", { name: "Add Hip Circles" }),
    );
    await screen.findByText(/^Hip Circles added to/);

    // act
    await user.click(
      within(pane).getByRole("button", { name: "Add Hip Circles" }),
    );

    // assert
    expect(
      await screen.findByText("Hip Circles is already in the warm-up"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Hip Circles added to/)).not.toBeInTheDocument();
    await advance(SAVE_DELAY_MS);
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    const [hypertrophy] = savedBlocks(saveRequests[0]).filter(
      (block) => block.type === "hypertrophy",
    );
    const openSession = firstListedSession(hypertrophy);
    expect(openSession.warmUp.items.map((item) => item.exerciseId)).toEqual([
      HIP_CIRCLES.id,
    ]);
  });

  it("keeps the drawer open when the add is refused on a phone", async () => {
    // arrange
    stubScreen("phone");
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = draftView({
      libraryExercises: [BARBELL_SQUAT, HIP_CIRCLES],
      libraryEquipment: ["Barbell"],
    });
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    await user.click(
      screen.getByRole("button", { name: "Add exercise to warm-up" }),
    );
    await user.click(
      within(
        await screen.findByRole("dialog", { name: "Exercise library" }),
      ).getByRole("button", { name: "Add Hip Circles" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Exercise library" }),
      ).not.toBeInTheDocument(),
    );
    await user.click(
      screen.getByRole("button", { name: "Add exercise to warm-up" }),
    );
    const drawer = await screen.findByRole("dialog", {
      name: "Exercise library",
    });

    // act
    await user.click(
      within(drawer).getByRole("button", { name: "Add Hip Circles" }),
    );

    // assert
    expect(
      await screen.findByText("Hip Circles is already in the warm-up"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Exercise library" }),
    ).toBeInTheDocument();
  });

  it("closes the drawer once the exercise is added on a phone", async () => {
    // arrange
    stubScreen("phone");
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = draftView({
      libraryExercises: [BARBELL_SQUAT, HIP_CIRCLES],
      libraryEquipment: ["Barbell"],
    });
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    await user.click(
      screen.getByRole("button", { name: "Add exercise to warm-up" }),
    );
    const drawer = await screen.findByRole("dialog", {
      name: "Exercise library",
    });

    // act
    await user.click(
      within(drawer).getByRole("button", { name: "Add Hip Circles" }),
    );

    // assert
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Exercise library" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("moves focus to the new exercise's actions button when the drawer closes after an add from an empty slot", async () => {
    // arrange
    stubScreen("phone");
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = draftView({
      libraryExercises: [BARBELL_SQUAT, HIP_CIRCLES],
      libraryEquipment: ["Barbell"],
    });
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    await user.click(
      screen.getByRole("button", {
        name: /^Add or drop an exercise\s*in A · Main lift$/,
      }),
    );
    const drawer = await screen.findByRole("dialog", {
      name: "Exercise library",
    });

    // act
    await user.click(
      within(drawer).getByRole("button", { name: "Add Barbell Back Squat" }),
    );

    // assert
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Exercise library" }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", { name: "Barbell Back Squat actions" }),
    ).toHaveFocus();
  });

  it("moves focus to the segment's actions button when the drawer closes after an exercise is chosen for a steady segment", async () => {
    // arrange
    stubScreen("phone");
    answerSaves(savedAt(FIRST_SAVE_AT));
    const treadmillWalk: LibraryExercise = {
      ...BARBELL_SQUAT,
      id: "treadmill-walk",
      name: "Treadmill walk",
      type: "cardio",
      unit: "time",
      pattern: null,
      role: null,
      primaryMuscles: [],
      secondaryMuscles: [],
      equipment: [],
    };
    storedView = draftView({ libraryExercises: [treadmillWalk] });
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    await user.click(
      within(screen.getByRole("region", { name: "Week" })).getByRole("button", {
        name: /^Moderate cardio/,
      }),
    );
    const steady = within(
      screen.getByRole("article", { name: "Moderate cardio" }),
    ).getByRole("article", { name: /^Steady/ });
    expect(steady).toHaveTextContent("No exercise yet");
    await user.click(
      within(steady).getByRole("button", { name: "Choose exercise" }),
    );
    const drawer = await screen.findByRole("dialog", {
      name: "Exercise library",
    });

    // act
    await user.click(
      within(drawer).getByRole("button", { name: "Add Treadmill walk" }),
    );

    // assert
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Exercise library" }),
      ).not.toBeInTheDocument(),
    );
    const named = within(
      screen.getByRole("article", { name: "Moderate cardio" }),
    ).getByRole("article", { name: /^Steady/ });
    expect(named).toHaveTextContent("Treadmill walk");
    expect(
      within(named).getByRole("button", { name: "1. Steady actions" }),
    ).toHaveFocus();
  });

  it("returns focus to the warm-up add button when the drawer closes after an add to the warm-up", async () => {
    // arrange
    stubScreen("phone");
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = draftView({
      libraryExercises: [BARBELL_SQUAT, HIP_CIRCLES],
      libraryEquipment: ["Barbell"],
    });
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    const opener = screen.getByRole("button", {
      name: "Add exercise to warm-up",
    });
    await user.click(opener);
    const drawer = await screen.findByRole("dialog", {
      name: "Exercise library",
    });

    // act
    await user.click(
      within(drawer).getByRole("button", { name: "Add Hip Circles" }),
    );

    // assert
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Exercise library" }),
      ).not.toBeInTheDocument(),
    );
    expect(opener).toHaveFocus();
  });
});

describe("an exercise's detail in the builder", () => {
  it("links to the exercise in the library, which asks before leaving while a save has failed", async () => {
    // arrange
    answerSaves(failing);
    storedView = draftView({
      libraryExercises: [BARBELL_SQUAT],
      libraryEquipment: ["Barbell"],
    });
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");
    await advance(SAVE_DELAY_MS);
    await screen.findByRole("alert");
    await openHypertrophyBlock(user);
    await user.click(
      within(
        screen.getByRole("complementary", { name: "Exercise library" }),
      ).getByRole("button", { name: "Barbell Back Squat" }),
    );
    const link = within(
      await screen.findByRole("dialog", { name: "Barbell Back Squat" }),
    ).getByRole("link", { name: "Edit in exercise library" });
    expect(link).toHaveAttribute("href", exerciseEditorPath(BARBELL_SQUAT.id));

    // act
    await user.click(link);

    // assert
    expect(
      await screen.findByRole("dialog", { name: "Unsaved changes" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Exercise page" }),
    ).not.toBeInTheDocument();
  });

  it("leaves for the exercise in the library once everything is saved", async () => {
    // arrange
    storedView = draftView({
      libraryExercises: [BARBELL_SQUAT],
      libraryEquipment: ["Barbell"],
    });
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    await user.click(
      within(
        screen.getByRole("complementary", { name: "Exercise library" }),
      ).getByRole("button", { name: "Barbell Back Squat" }),
    );

    // act
    await user.click(
      await screen.findByRole("link", { name: "Edit in exercise library" }),
    );

    // assert
    expect(
      await screen.findByRole("heading", { name: "Exercise page" }),
    ).toBeInTheDocument();
  });
});

describe("an archived exercise in the builder", () => {
  const LEG_PRESS: LibraryExercise = {
    ...BARBELL_SQUAT,
    id: "leg-press",
    name: "Leg Press",
    equipment: ["Machine"],
  };

  function draftHoldingArchived(archived: readonly LibraryExercise[]) {
    const plan = filledPlan();

    return draftView({
      content: {
        ...plan,
        plan: {
          blocks: plan.plan.blocks.map((block) => ({
            ...block,
            sessions: block.sessions.map((session) => ({
              ...session,
              rows: session.rows.map((row) => ({
                ...row,
                substitutions: [LEG_PRESS.id],
              })),
            })),
          })),
        },
      },
      libraryExercises: [BARBELL_SQUAT, LEG_PRESS].map((exercise) =>
        archived.includes(exercise)
          ? { ...exercise, archived: true }
          : exercise,
      ),
      libraryEquipment: ["Barbell", "Machine"],
    });
  }

  function squatCard(): HTMLElement {
    const [card] = screen.getAllByRole("article", {
      name: "A Barbell Back Squat",
    });

    return card;
  }

  it("opens the detail of an archived exercise from its card, reading archived and without the library link", async () => {
    // arrange
    storedView = draftHoldingArchived([BARBELL_SQUAT]);
    const user = await renderBuilder();
    await openHypertrophyBlock(user);

    // act
    await user.click(
      within(squatCard()).getByRole("button", {
        name: "Barbell Back Squat",
        description: /^archived/,
      }),
    );

    // assert
    const detail = await screen.findByRole("dialog", {
      name: "Barbell Back Squat",
    });
    expect(
      within(detail).getByRole("heading", {
        level: 2,
        name: "Barbell Back Squat",
      }),
    ).toHaveAccessibleDescription("archived");
    expect(
      within(detail).queryByRole("link", { name: "Edit in exercise library" }),
    ).toBeNull();
  });

  it("lists an archived substitution with archived in the row's Substitutions", async () => {
    // arrange
    storedView = draftHoldingArchived([LEG_PRESS]);
    const user = await renderBuilder();
    await openHypertrophyBlock(user);

    // act
    await user.click(
      within(squatCard()).getByRole("button", {
        name: /^Details\s?for Barbell Back Squat$/,
      }),
    );

    // assert
    const substitutions = within(squatCard()).getByRole("group", {
      name: "Substitutions",
    });
    expect(
      within(substitutions).getByRole("button", {
        name: /^Leg Press\s?archived/,
      }),
    ).toBeInTheDocument();
  });
});

describe("a later draft of a plan under way", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reads where each block stands in the rail and dates the overview's weeks, with no form-day key", async () => {
    // arrange
    storedView = laterDraft(SIXTEENTH_DECEMBER);
    const user = await renderBuilder();

    // act
    await user.click(
      within(sectionList()).getByRole("button", { name: "Overview" }),
    );

    // assert
    expect(railEntry(/^1\s?Foundation/)).toHaveTextContent("week 2 of 4");
    expect(railEntry(/^2\s?Hypertrophy/)).toHaveTextContent("starts 1 January");
    expect(railEntry(/^3\s?Deload/)).toHaveTextContent("starts 12 February");
    expect(overviewOpener(1, "Foundation")).toHaveTextContent("· week 2 of 4");
    expect(
      screen.getByRole("list", { name: "Hypertrophy weeks" }).parentElement,
    ).toHaveTextContent("1 Jan–11 Feb");
    expect(
      screen.getByRole("button", {
        name: "Week 2 of 11, 11 Dec to 17 Dec, Foundation week 2 of 4, this week, open block",
      }),
    ).toHaveTextContent("Now");
    expect(document.body).not.toHaveTextContent(/check-in form day/i);
    expect(document.body).not.toHaveTextContent(/every two weeks/i);
  });

  it("opens on the block she is in without a hash", async () => {
    // arrange
    storedView = laterDraft(SIXTEENTH_DECEMBER);

    // act
    await renderBuilder();

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Block 1 · Foundation",
      }),
    ).toBeInTheDocument();
  });

  it("opens on the overview once the plan has run out", async () => {
    // arrange
    storedView = laterDraft(TENTH_MARCH);

    // act
    await renderBuilder();

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Overview" }),
    ).toBeInTheDocument();
  });

  it("shows the empty sessions of ended blocks muted and counts no problem for them", async () => {
    // arrange
    storedView = laterDraft(TENTH_MARCH);

    // act
    await renderBuilder();

    // assert
    const deloadEntry = railEntry(/^3\s?Deload/);
    expect(deloadEntry).toHaveTextContent("ended 18 February 3 sessions empty");
    expect(within(deloadEntry).getByText("3 sessions empty")).not.toHaveClass(
      "text-feedback-warning",
    );
    expect(
      within(overviewOpener(3, "Deload")).getByText("0 of 3 sessions"),
    ).toHaveClass("text-text-muted");
    expect(
      within(screen.getByRole("banner")).queryByRole("button", {
        name: / to fix before publishing$/,
      }),
    ).not.toBeInTheDocument();
  });

  it("reads her standing on the coach's own calendar day, the time zone the publish request sends", async () => {
    // arrange
    vi.useRealTimers();
    const actual = new Intl.DateTimeFormat().resolvedOptions();
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
      ...actual,
      timeZone: "Pacific/Auckland",
    });
    storedView = laterDraft("2026-12-31T12:00:00.000Z", {
      dayOne: "2026-12-04T09:00:00.000Z",
    });

    // act
    await renderBuilder();

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Block 2 · Hypertrophy",
      }),
    ).toBeInTheDocument();
    expect(railEntry(/^1\s?Foundation/)).toHaveTextContent("ended 31 December");
  });

  it("names the version it was started from in the top bar", async () => {
    // arrange
    storedView = laterDraft(SIXTEENTH_DECEMBER);

    // act
    await renderBuilder();

    // assert
    expect(
      screen.getByText("Jane Doe · v2 draft · from v1, 4 December"),
    ).toBeInTheDocument();
  });

  it("shows the level and the language as fixed once a version is published", async () => {
    // arrange
    storedView = laterDraft(SIXTEENTH_DECEMBER);
    const user = await renderBuilder();

    // act
    await user.click(
      within(sectionList()).getByRole("button", { name: "Overview" }),
    );

    // assert
    const settings = screen.getByRole("group", { name: "Program settings" });
    expect(within(settings).queryByRole("combobox")).toBeNull();
    expect(settings).toHaveTextContent("LevelBeginner");
    expect(settings).toHaveTextContent("LanguageEnglish");
    expect(
      within(settings).getByRole("button", {
        name: "Why the level is fixed",
      }),
    ).toBeInTheDocument();
    expect(
      within(settings).getByRole("button", {
        name: "Why the language is fixed",
      }),
    ).toBeInTheDocument();
  });

  it("keeps a started block in its place: no reorder, remove unavailable with the reason, and nothing moves above it", async () => {
    // arrange
    storedView = laterDraft(FOURTH_JANUARY);
    const user = await renderBuilder();
    await user.click(
      within(sectionList()).getByRole("button", { name: "Overview" }),
    );

    // act
    const deloadHandle = screen.getByRole("button", {
      name: "Reorder Deload block",
    });
    deloadHandle.focus();
    await user.keyboard("{ArrowUp}");
    await advance(SAVE_DELAY_MS);

    // assert
    expect(
      screen.queryByRole("button", { name: "Reorder Foundation block" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Reorder Hypertrophy block" }),
    ).toBeNull();
    expect(openButtonOrder()).toEqual(["Foundation", "Hypertrophy", "Deload"]);
    expect(saveRequests).toEqual([]);
    for (const name of [
      "Remove block 1, Foundation",
      "Remove block 2, Hypertrophy",
    ]) {
      const remove = screen.getByRole("button", { name });
      await user.hover(remove);
      expect(remove).toHaveAttribute("aria-disabled", "true");
      expect(remove).toHaveAccessibleDescription(STARTED_BLOCK_REASON);
      await user.unhover(remove);
    }
    expect(
      screen.getByRole("button", { name: "Remove block 3, Deload" }),
    ).not.toHaveAttribute("aria-disabled");
  });

  it("offers no remove for a started block in its block actions, and adds a block after the last one", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = laterDraft(FOURTH_JANUARY);
    const user = await renderBuilder();
    await screen.findByRole("heading", {
      level: 1,
      name: "Block 2 · Hypertrophy",
    });

    // act
    await user.click(screen.getByRole("button", { name: "Block actions" }));
    const remove = await screen.findByRole("menuitem", {
      name: "Remove block",
    });
    await user.hover(remove);

    // assert
    expect(remove).toHaveAttribute("aria-disabled", "true");
    await waitFor(() =>
      expect(remove).toHaveAccessibleDescription(STARTED_BLOCK_REASON),
    );
    await user.keyboard("{Escape}");
    await user.click(
      within(sectionList()).getByRole("button", { name: "Add block" }),
    );
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Add block",
      }),
    );
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Block 4 · Hypertrophy",
      }),
    ).toBeInTheDocument();
  });

  it("refuses fewer weeks than she has run in the block she is in, on the overview, keeping what was typed unsaved until the field is left", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = laterDraft(SIXTEENTH_DECEMBER);
    const user = await renderBuilder();
    await user.click(
      within(sectionList()).getByRole("button", { name: "Overview" }),
    );
    const weeks = screen.getByRole("spinbutton", { name: "Weeks of block 1" });

    // act
    await user.clear(weeks);
    await user.type(weeks, "1");
    await advance(SAVE_DELAY_MS);

    // assert
    expect(weeks).toHaveValue(1);
    expect(weeks).toBeInvalid();
    expect(weeks).toHaveAccessibleDescription(
      "This block has already run 2 weeks",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This block has already run 2 weeks",
    );
    expect(saveRequests).toEqual([]);
    await user.tab();
    expect(weeks).toHaveValue(4);
    expect(weeks).toHaveAccessibleDescription(
      "This block has already run 2 weeks",
    );
  });

  it("takes a length she types digit by digit through a refused first digit, on the overview", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = laterDraft(SIXTEENTH_DECEMBER);
    const user = await renderBuilder();
    await user.click(
      within(sectionList()).getByRole("button", { name: "Overview" }),
    );
    const weeks = screen.getByRole("spinbutton", { name: "Weeks of block 1" });

    // act
    await user.clear(weeks);
    await user.type(weeks, "12");
    await advance(SAVE_DELAY_MS);

    // assert
    expect(weeks).toHaveValue(12);
    expect(weeks).not.toBeInvalid();
    expect(savedBlocks(saveRequests.at(-1)!)[0].weeks).toBe(12);
  });

  it("refuses fewer weeks than she has run in the block's own settings too", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = laterDraft(SIXTEENTH_DECEMBER);
    const user = await renderBuilder();
    await screen.findByRole("heading", {
      level: 1,
      name: "Block 1 · Foundation",
    });
    const weeks = screen.getByRole("spinbutton", { name: "Weeks" });

    // act
    await user.clear(weeks);
    await user.type(weeks, "1");
    await advance(SAVE_DELAY_MS);

    // assert
    expect(weeks).toHaveValue(1);
    expect(weeks).toBeInvalid();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This block has already run 2 weeks",
    );
    expect(saveRequests).toEqual([]);
    await user.type(weeks, "2");
    await advance(SAVE_DELAY_MS);
    expect(weeks).toHaveValue(12);
    expect(savedBlocks(saveRequests.at(-1)!)[0].weeks).toBe(12);
  });

  it("lets the blocks ahead swap and be removed", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = laterDraft(SIXTEENTH_DECEMBER);
    const user = await renderBuilder();
    await user.click(
      within(sectionList()).getByRole("button", { name: "Overview" }),
    );

    // act
    screen.getByRole("button", { name: "Reorder Deload block" }).focus();
    await user.keyboard("{ArrowUp}");
    await advance(SAVE_DELAY_MS);

    // assert
    expect(openButtonOrder()).toEqual(["Foundation", "Deload", "Hypertrophy"]);
    expect(
      savedBlocks(saveRequests.at(-1)!).map((block) => block.type),
    ).toEqual(["foundation", "deload", "hypertrophy"]);
    expect(
      screen.getByRole("button", { name: "Remove block 2, Deload" }),
    ).not.toHaveAttribute("aria-disabled");
    await user.click(
      screen.getByRole("button", { name: "Remove block 3, Hypertrophy" }),
    );
    const confirm = screen.queryByRole("button", { name: "Remove block" });
    if (confirm) await user.click(confirm);
    expect(openButtonOrder()).toEqual(["Foundation", "Deload"]);
  });

  it("turns the block she is in into a Deload in its first week", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = laterDraft(FOURTH_JANUARY);
    const user = await renderBuilder();
    await user.click(
      within(sectionList()).getByRole("button", { name: "Overview" }),
    );

    // act
    await chooseOption(user, "Type of block 2", "Deload");

    // assert
    expect(
      screen.getByRole("combobox", { name: "Type of block 2" }),
    ).toHaveTextContent("Deload");
  });

  it("refuses to turn the block she is in into a Deload once more than a week has run, saying so at the type", async () => {
    // arrange
    storedView = laterDraft(EIGHTH_JANUARY);
    const user = await renderBuilder();
    await user.click(
      within(sectionList()).getByRole("button", { name: "Overview" }),
    );

    // act
    await chooseOption(user, "Type of block 2", "Deload");

    // assert
    const type = screen.getByRole("combobox", { name: "Type of block 2" });
    expect(type).toHaveTextContent("Hypertrophy");
    expect(type).toBeInvalid();
    expect(type).toHaveAccessibleDescription(
      "This block has already run 2 weeks. A Deload lasts one week.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This block has already run 2 weeks. A Deload lasts one week.",
    );
  });

  it("saves an edited set in the block she is in as any draft does", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const content = filledPlan();
    const [foundation] = content.plan.blocks;
    const [first, ...rest] = foundation.sessions;
    const warmUpSet = {
      id: "warm-up-squat",
      exerciseId: BARBELL_SQUAT.id,
      sets: 1,
      reps: { min: 10, max: 10 },
    };
    storedView = laterDraft(SIXTEENTH_DECEMBER, {
      libraryExercises: [BARBELL_SQUAT],
      content: {
        ...content,
        plan: {
          blocks: [
            {
              ...foundation,
              sessions: [{ ...first, warmUp: { items: [warmUpSet] } }, ...rest],
            },
            ...content.plan.blocks.slice(1),
          ],
        },
      },
    });
    const user = await renderBuilder();
    const reps = await screen.findByRole("textbox", {
      name: "Barbell Back Squat reps",
    });

    // act
    await user.clear(reps);
    await user.type(reps, "8");
    await advance(SAVE_DELAY_MS);

    // assert
    expect(
      savedBlocks(saveRequests.at(-1)!)[0].sessions[0].warmUp.items,
    ).toEqual([{ ...warmUpSet, reps: { min: 8, max: 8 } }]);
  });

  it("marks an archived exercise copied from the published version as archived, intact", async () => {
    // arrange
    storedView = laterDraft(SIXTEENTH_DECEMBER, {
      content: filledPlan(),
      libraryExercises: [{ ...BARBELL_SQUAT, archived: true }],
    });

    // act
    await renderBuilder();

    // assert
    const [card] = await screen.findAllByRole("article", {
      name: "A Barbell Back Squat",
    });
    expect(
      within(card).getByRole("button", {
        name: "Barbell Back Squat",
        description: /^archived/,
      }),
    ).toBeInTheDocument();
  });

  it("dates a block added after the plan ran out, says the week she would start in, and keeps it free", async () => {
    // arrange
    const plan = beginnerPlan();
    const added = new ProgramSuggestions({
      libraryExercises: [],
      newId: idsFrom("added"),
    }).newBlock("hypertrophy", 4, {
      setup: { ...BLOCK_SETUP, level: "beginner" },
    });
    storedView = laterDraft(TENTH_MARCH, {
      content: { ...plan, plan: { blocks: [...plan.plan.blocks, added] } },
    });

    // act
    const user = await renderBuilder();

    // assert
    expect(railEntry(/^1\s?Foundation/)).toHaveTextContent("ended 31 December");
    expect(railEntry(/^4\s?Hypertrophy/)).toHaveTextContent(
      "from 19 February Jane would start in week 3",
    );
    expect(overviewOpener(4, "Hypertrophy")).toHaveTextContent(
      "· 19 Feb–18 Mar · Jane would start in week 3",
    );
    expect(
      screen.getByRole("spinbutton", { name: "Weeks of block 4" }),
    ).toHaveAccessibleDescription(
      "2 weeks have already passed. Add 2 weeks to give her the whole block.",
    );
    expect(
      screen.getByRole("button", { name: "Reorder Hypertrophy block" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Remove block 4, Hypertrophy" }),
    ).not.toHaveAttribute("aria-disabled");
    await user.click(overviewOpener(4, "Hypertrophy"));
    expect(
      await screen.findByText(
        "19 February–18 March · Jane would start in week 3",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Weeks" })).toBeEnabled();
  });

  it("asks before discarding that everything since version 1 is lost, and opens the program page", async () => {
    // arrange
    answerDiscard(() =>
      HttpResponse.json({
        status: "discarded",
        redirectTo: programPagePath(CLIENT_ID),
      }),
    );
    storedView = laterDraft(SIXTEENTH_DECEMBER);
    const user = await renderBuilder();
    await openDiscardConfirmation(user);

    // act
    await user.click(
      within(discardConfirmation()).getByRole("button", {
        name: "Discard draft",
      }),
    );

    // assert
    expect(
      await screen.findByRole("heading", { name: "Program page" }),
    ).toBeInTheDocument();
  });
});

describe("a draft that would move her", () => {
  const TWENTY_SECOND_JANUARY = "2027-01-22T12:00:00.000Z";
  const PLACE = "Jane’s place in the plan";
  const RESTORE = "Restore started blocks";

  type Blocks = readonly Block[];
  type OffPlaceCase = {
    name: string;
    now: string;
    blocks: (published: Blocks) => Block[];
    restored: (published: Blocks, draft: Blocks) => Block[];
  };

  const MISSING: OffPlaceCase = {
    name: "Hypertrophy removed",
    now: FOURTH_JANUARY,
    blocks: ([foundation, , deload]) => [foundation, deload],
    restored: ([foundation, hypertrophy, deload]) => [
      foundation,
      hypertrophy,
      deload,
    ],
  };
  const MOVED: OffPlaceCase = {
    name: "Hypertrophy moved after the Deload",
    now: FOURTH_JANUARY,
    blocks: ([foundation, hypertrophy, deload]) => [
      foundation,
      { ...deload },
      { ...hypertrophy, split: { ...hypertrophy.split, name: "Her own" } },
    ],
    restored: (_, [foundation, deload, hypertrophy]) => [
      foundation,
      hypertrophy,
      deload,
    ],
  };
  const LENGTHENED: OffPlaceCase = {
    name: "Foundation lengthened to 6 weeks",
    now: FOURTH_JANUARY,
    blocks: ([foundation, hypertrophy, deload]) => [
      { ...foundation, weeks: 6 },
      hypertrophy,
      deload,
    ],
    restored: (published) => [...published],
  };
  const SHORTENED: OffPlaceCase = {
    name: "Hypertrophy shortened to 2 weeks",
    now: TWENTY_SECOND_JANUARY,
    blocks: ([foundation, hypertrophy, deload]) => [
      foundation,
      { ...hypertrophy, weeks: 2 },
      deload,
    ],
    restored: (published) => [...published],
  };

  // Version 1 is the filled beginner plan, so a restored draft refuses
  // nothing else.
  function publishedBlocks(): Block[] {
    return filledPlan().plan.blocks;
  }

  function offPlaceDraft(now: string, blocks: Block[]): ProgramDraftView {
    const draft = laterDraft(now, {
      content: { ...filledPlan(), plan: { blocks } },
    });

    return draft.state === "draft" && draft.publishedPlan
      ? {
          ...draft,
          publishedPlan: { ...draft.publishedPlan, blocks: publishedBlocks() },
        }
      : draft;
  }

  function openCase(offPlace: OffPlaceCase): ProgramDraftView {
    return offPlaceDraft(offPlace.now, offPlace.blocks(publishedBlocks()));
  }

  async function openOverview(user: ReturnType<typeof userEvent.setup>) {
    await user.click(
      within(sectionList()).getByRole("button", { name: /^Overview/ }),
    );
    await screen.findByRole("heading", { level: 1, name: "Overview" });
  }

  function editor(): HTMLElement {
    return screen.getByRole("main", { name: "Program editor" });
  }

  function placeAlert(): HTMLElement | null {
    return within(editor()).queryByRole("alert");
  }

  function blockRows(): HTMLElement[] {
    return within(
      within(editor()).getByRole("list", { name: "Blocks" }),
    ).getAllByRole("listitem");
  }

  function problemCount(): HTMLElement {
    return within(screen.getByRole("banner", { hidden: true })).getByRole(
      "button",
      { name: / to fix before publishing$/, hidden: true },
    );
  }

  function dialog(): HTMLElement {
    return screen.getByRole("dialog", { name: "Publish version 2" });
  }

  async function expectAnnounced(
    text: string,
    where: Pick<typeof screen, "getAllByRole"> = screen,
  ) {
    await waitFor(() =>
      expect(
        where
          .getAllByRole("status")
          .some((region) => region.textContent === text),
      ).toBe(true),
    );
  }

  async function settleSaves() {
    await advance(SAVE_DELAY_MS);
    await waitFor(() => expect(saveRequests).toHaveLength(1));
  }

  beforeEach(() => {
    answerSaves(savedAt(FIRST_SAVE_AT));
  });

  it.each([
    {
      offPlace: MISSING,
      shown: () =>
        expect(placeAlert()).toHaveTextContent(
          "This draft would move Jane from where she is in the plan.Hypertrophy, block 2, has started and is missing.",
        ),
    },
    {
      offPlace: MOVED,
      shown: () =>
        expect(
          within(blockRows()[2]).getByText(
            "Hypertrophy has started, so it stays block 2",
          ),
        ).toBeInTheDocument(),
    },
    {
      offPlace: LENGTHENED,
      shown: () =>
        expect(
          within(blockRows()[0]).getByText(
            "Foundation ended at 4 weeks. Its length cannot change.",
          ),
        ).toBeInTheDocument(),
    },
    {
      offPlace: SHORTENED,
      shown: () =>
        expect(
          within(blockRows()[1]).getByText(
            "Hypertrophy has already run 4 weeks",
          ),
        ).toBeInTheDocument(),
    },
  ])(
    "names the block on the overview and counts it, $offPlace.name",
    async ({ offPlace, shown }) => {
      // arrange
      storedView = openCase(offPlace);
      const user = await renderBuilder();

      // act
      await openOverview(user);

      // assert
      shown();
      expect(placeAlert()).toHaveTextContent(
        "This draft would move Jane from where she is in the plan.",
      );
      expect(
        within(placeAlert() as HTMLElement).getByRole("button", {
          name: RESTORE,
        }),
      ).toBeInTheDocument();
      expect(problemCount()).toHaveAccessibleName(
        "1 problem to fix before publishing",
      );
    },
  );

  it("marks a block the refusals name in the rail", async () => {
    // arrange
    storedView = openCase(LENGTHENED);

    // act
    await renderBuilder();

    // assert
    expect(railEntry(/^1\s?Foundation\s*has a problem/)).toBeInTheDocument();
  });

  it("uses his own pronoun for a man", async () => {
    // arrange
    const draft = openCase(MISSING);
    storedView =
      draft.state === "draft"
        ? { ...draft, client: { ...draft.client, gender: "male" } }
        : draft;
    const user = await renderBuilder();

    // act
    await openOverview(user);

    // assert
    expect(placeAlert()).toHaveTextContent(
      "This draft would move Jane from where he is in the plan.",
    );
  });

  it.each([MISSING, MOVED, LENGTHENED, SHORTENED])(
    "restores what has started from the overview and saves it, $name",
    async (offPlace) => {
      // arrange
      storedView = openCase(offPlace);
      const user = await renderBuilder();
      await openOverview(user);
      const draftBlocks = offPlace.blocks(publishedBlocks());

      // act
      await user.click(
        within(placeAlert() as HTMLElement).getByRole("button", {
          name: RESTORE,
        }),
      );

      // assert
      expect(placeAlert()).not.toBeInTheDocument();
      expect(
        screen.getByRole("heading", { level: 1, name: "Overview" }),
      ).toHaveFocus();
      await expectAnnounced("Started blocks restored");
      await settleSaves();
      expect(savedBlocks(saveRequests[0])).toEqual(
        offPlace.restored(publishedBlocks(), draftBlocks),
      );
      expect(
        screen.queryByRole("button", { name: / to fix before publishing$/ }),
      ).not.toBeInTheDocument();
    },
  );

  it("stays on the overview it opened on once the missing block is restored", async () => {
    // arrange
    storedView = openCase(MISSING);
    const user = await renderBuilder();
    await screen.findByRole("heading", { level: 1, name: "Overview" });

    // act
    await user.click(
      within(placeAlert() as HTMLElement).getByRole("button", {
        name: RESTORE,
      }),
    );

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Overview" }),
    ).toHaveFocus();
    expect(
      within(sectionList()).getByRole("button", { name: /^Overview/ }),
    ).toHaveAttribute("aria-current", "true");
  });

  it("opens the review with her place first and restores from there", async () => {
    // arrange
    storedView = openCase(LENGTHENED);
    const user = await renderBuilder();
    await openOverview(user);
    await user.click(problemCount());
    const review = await screen.findByRole("dialog", {
      name: "Review the draft",
    });
    expect(
      within(review).getAllByRole("heading", { level: 3 })[0],
    ).toHaveTextContent(PLACE);
    expect(
      within(review).getByRole("button", {
        name: "Foundation ended at 4 weeks. Its length cannot change.",
      }),
    ).toBeInTheDocument();
    expect(
      within(review).getByText(
        "Puts back what Jane has already trained. Your other changes stay.",
      ),
    ).toBeInTheDocument();

    // act
    await user.click(within(review).getByRole("button", { name: RESTORE }));

    // assert
    expect(
      within(review).queryByRole("list", { name: PLACE }),
    ).not.toBeInTheDocument();
    expect(
      within(review).getByRole("heading", {
        level: 2,
        name: "Review the draft",
      }),
    ).toHaveFocus();
    await expectAnnounced("Started blocks restored");
    await settleSaves();
    expect(savedBlocks(saveRequests[0])).toEqual(publishedBlocks());
  });

  it("lists a missing block in the review as text, not a control", async () => {
    // arrange
    storedView = openCase(MISSING);
    const user = await renderBuilder();
    await openOverview(user);

    // act
    await user.click(problemCount());

    // assert
    const place = within(
      await screen.findByRole("dialog", { name: "Review the draft" }),
    ).getByRole("list", { name: PLACE });
    expect(
      within(place)
        .getByText("Hypertrophy has started and is missing from this draft")
        .closest("button"),
    ).toBeNull();
  });

  it("opens the publish dialog with her place first, Publish unavailable, and restores from there", async () => {
    // arrange
    storedView = openCase(MOVED);
    const user = await renderBuilder();
    await openOverview(user);
    await user.click(topBarPublish());
    expect(
      within(dialog()).getAllByRole("heading", { level: 3 })[0],
    ).toHaveTextContent(PLACE);
    expect(
      within(dialog()).getByRole("button", { name: "Publish" }),
    ).toBeDisabled();

    // act
    await user.click(within(dialog()).getByRole("button", { name: RESTORE }));

    // assert
    expect(
      within(dialog()).queryByRole("list", { name: PLACE }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog()).getByRole("button", { name: "Keep editing" }),
    ).toHaveFocus();
    await expectAnnounced("Started blocks restored", within(dialog()));
    await settleSaves();
    await waitFor(() =>
      expect(
        within(dialog()).getByRole("button", {
          name: /^Publish( anyway)?$/,
        }),
      ).toBeEnabled(),
    );
  });

  it("reads a block held shorter than the weeks run as the week she is in, and accepts its length once raised to them", async () => {
    // arrange
    storedView = openCase(SHORTENED);
    const user = await renderBuilder();
    await openOverview(user);
    const weeks = within(blockRows()[1]).getByRole("spinbutton", {
      name: "Weeks of block 2",
    });
    expect(railEntry(/^2\s?Hypertrophy/)).toHaveTextContent("week 4");
    expect(railEntry(/^2\s?Hypertrophy/)).not.toHaveTextContent(/week 4 of/);
    expect(overviewOpener(2, "Hypertrophy")).toHaveTextContent("· week 4");
    expect(overviewOpener(2, "Hypertrophy")).not.toHaveTextContent(/week 4 of/);
    expect(weeks).toHaveAttribute("aria-invalid", "true");
    expect(weeks).toHaveAccessibleDescription(
      "Hypertrophy has already run 4 weeks",
    );

    // act
    await user.clear(weeks);
    await user.type(weeks, "3");
    const refusedThree = screen.getByText("This block has already run 4 weeks");
    await user.clear(weeks);
    await user.type(weeks, "4");

    // assert
    expect(refusedThree).not.toBeInTheDocument();
    expect(weeks).toHaveValue(4);
    expect(weeks).not.toHaveAttribute("aria-invalid");
    expect(
      screen.queryByText("Hypertrophy has already run 4 weeks"),
    ).not.toBeInTheDocument();
    await settleSaves();
    expect(savedBlocks(saveRequests[0])[1].weeks).toBe(4);
  });

  it.each([MISSING, MOVED, LENGTHENED, SHORTENED])(
    "opens without changing the draft, $name",
    async (offPlace) => {
      // arrange
      storedView = openCase(offPlace);
      const user = await renderBuilder();

      // act
      await openOverview(user);
      await advance(SAVE_DELAY_MS * 2);

      // assert
      expect(requestLog).toEqual([]);
      expect(placeAlert()).toBeInTheDocument();
    },
  );

  it("shows the refusal the server gives on the publish day, and her standing on that day behind it", async () => {
    // arrange
    const [, hypertrophy] = publishedBlocks();
    storedView = openCase({ ...MISSING, now: SIXTEENTH_DECEMBER });
    answerPublish(() =>
      HttpResponse.json(
        {
          error: "refused",
          refusals: [
            {
              code: "started-block-missing",
              originId: hypertrophy.originId,
              place: 2,
              type: "hypertrophy",
            },
          ],
          now: FOURTH_JANUARY,
        },
        { status: 409 },
      ),
    );
    const user = await renderBuilder();
    await openOverview(user);
    expect(
      screen.queryByRole("button", { name: / to fix before publishing$/ }),
    ).not.toBeInTheDocument();
    await user.click(topBarPublish());

    // act
    await user.click(
      within(dialog()).getByRole("button", { name: /^Publish( anyway)?$/ }),
    );

    // assert
    const alert = await within(dialog()).findByRole("alert");
    expect(alert).toHaveTextContent(
      "Version 2 wasn’t published. Your draft is unchanged.",
    );
    const place = within(dialog()).getByRole("list", { name: PLACE });
    expect(
      alert.compareDocumentPosition(place) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      within(place).getByText(
        "Hypertrophy has started and is missing from this draft",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog()).getByRole("button", { name: RESTORE }),
    ).toBeInTheDocument();
    const hiddenRail = screen.getByRole("navigation", {
      name: "Program sections",
      hidden: true,
    });
    expect(
      within(hiddenRail).getByRole("button", {
        name: /^1\s?Foundation/,
        hidden: true,
      }),
    ).toHaveTextContent("ended 31 December");
  });
});

describe("a draft of version 1", () => {
  it("shows no date, standing or lock anywhere", async () => {
    // arrange, act
    await renderBuilder();

    // assert
    expect(railEntry(/^1\s?Foundation/)).toHaveTextContent("weeks 1–4");
    expect(railEntry(/^2\s?Hypertrophy/)).toHaveTextContent("weeks 5–10");
    for (const type of ["Foundation", "Hypertrophy", "Deload"]) {
      expect(
        screen.getByRole("button", { name: `Reorder ${type} block` }),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByRole("button", { name: "Remove block 1, Foundation" }),
    ).not.toHaveAttribute("aria-disabled");
    expect(screen.queryByText("Now")).toBeNull();
    expect(screen.queryByText(/Check-in form day/)).toBeNull();
    expect(screen.getByRole("combobox", { name: "Level" })).toBeEnabled();
  });
});

describe("publishing version 1 from the top bar", () => {
  it("opens the dialog on Keep editing, saying the client sees the version, with Publish anyway available when nothing refuses and a warning is listed", async () => {
    // arrange
    storedView = draftView({ content: filledPlan() });
    const user = await renderBuilder();

    // act
    await user.click(topBarPublish());

    // assert
    const dialog = publishDialog();
    expect(dialog).toHaveAccessibleDescription(PUBLISH_DESCRIPTION);
    expect(
      within(dialog).getByRole("button", { name: "Keep editing" }),
    ).toHaveFocus();
    expect(dialogPublish("Publish anyway")).toBeEnabled();
    expect(
      within(dialog).queryByRole("list", { name: "Before you can publish" }),
    ).not.toBeInTheDocument();
  });

  it("lists what refuses publishing without the sentence, holds Publish against pointer and keyboard, and opens the refused block with focus on its heading", async () => {
    // arrange
    const user = await renderBuilder();
    await user.click(topBarPublish());
    const dialog = publishDialog();

    // act
    await user.click(dialogPublish("Publish"));
    await user.keyboard("{Enter}");

    // assert
    expect(dialog).not.toHaveAccessibleDescription(PUBLISH_DESCRIPTION);
    expect(dialogPublish("Publish")).toBeDisabled();
    expect(publishRequests).toEqual([]);
    expect(
      within(
        within(dialog).getByRole("list", { name: "Before you can publish" }),
      )
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual([
      "Foundation block 1 has sessions without exercises in the next 14 days",
      "Foundation block 1 has an empty cardio day in the next 14 days Build that cardio day, or make it a session or a rest day.",
    ]);

    // act
    await user.click(
      within(dialog).getByRole("button", {
        name: /^Foundation block 1 has sessions without exercises/,
      }),
    );

    // assert
    await waitFor(() =>
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: "Block 1 · Foundation",
        }),
      ).toHaveFocus(),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("holds Publish until her start date, saying when it opens on hover and on keyboard focus, and opens nothing on click, Enter or Space", async () => {
    // arrange
    storedView = draftView({
      content: filledPlan(),
      now: TODAY,
      publishOpensAt: HER_START,
    });
    const user = await renderBuilder();
    const publish = topBarPublish();

    // act
    await user.hover(publish);

    // assert
    expect(publish).toHaveAttribute("aria-disabled", "true");
    expect(publish).toHaveAccessibleDescription(
      "Publishing opens on 13 December",
    );

    // act
    await user.unhover(publish);
    await tabTo(user, publish);

    // assert
    expect(publish).toHaveAccessibleDescription(
      "Publishing opens on 13 December",
    );

    // act
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    await user.click(publish);

    // assert
    expect(
      screen.queryByRole("dialog", { name: "Publish version 1" }),
    ).not.toBeInTheDocument();
  });

  it("holds Publish from her start day on no longer", async () => {
    // arrange
    storedView = draftView({
      content: filledPlan(),
      now: "2026-12-13T12:00:00.000Z",
      publishOpensAt: HER_START,
    });
    const user = await renderBuilder();

    // act
    await user.click(topBarPublish());

    // assert
    expect(publishDialog()).toBeInTheDocument();
  });

  it("holds Publish once her coaching has ended, which wins over her start date", async () => {
    // arrange
    storedView = draftView({
      content: filledPlan(),
      coachingEnded: true,
      now: TODAY,
      publishOpensAt: HER_START,
    });
    const user = await renderBuilder();
    const publish = topBarPublish();

    // act
    await user.hover(publish);
    await user.click(publish);

    // assert
    expect(publish).toHaveAttribute("aria-disabled", "true");
    expect(publish).toHaveAccessibleDescription(
      "Her coaching has ended, so this draft can’t be published.",
    );
    expect(
      screen.queryByRole("dialog", { name: "Publish version 1" }),
    ).not.toBeInTheDocument();
  });

  it("says Saving… on Publish while a save is under way and offers Publish anyway once it lands, the dialog still open", async () => {
    // arrange
    storedView = draftView({ content: filledPlan() });
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();
    await chooseLevel(user, "Intermediate");

    // act
    await user.click(topBarPublish());

    // assert
    const saving = within(publishDialog()).getByRole("button", {
      name: "Saving…",
    });
    expect(saving).toBeDisabled();
    expect(saving).toHaveAttribute("aria-busy", "true");

    // act
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(dialogPublish("Publish anyway")).toBeEnabled());
    expect(publishDialog()).toBeInTheDocument();
  });

  it("says the changes are not saved with a way to try again, and offers Publish anyway once the save lands, moving focus from the alert to Keep editing", async () => {
    // arrange
    storedView = draftView({ content: filledPlan() });
    answerSaves(failing);
    const user = await renderBuilder();
    await chooseLevel(user, "Intermediate");
    await advance(SAVE_DELAY_MS);
    await screen.findByRole("alert");
    await user.click(topBarPublish());
    const dialog = publishDialog();

    // assert
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      NOT_SAVED_IN_DIALOG,
    );
    expect(dialogPublish("Publish anyway")).toBeDisabled();

    // act
    answerSaves(savedAt(FIRST_SAVE_AT));
    await user.click(
      within(dialog).getByRole("button", { name: "Try again now" }),
    );

    // assert
    await waitFor(() =>
      expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument(),
    );
    expect(dialogPublish("Publish anyway")).toBeEnabled();
    expect(
      within(dialog).getByRole("button", { name: "Keep editing" }),
    ).toHaveFocus();
  });

  it("keeps Publish reading Publish, held, while a refusal is listed and a save is under way", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();
    await chooseLevel(user, "Intermediate");

    // act
    await user.click(topBarPublish());

    // assert
    expect(dialogPublish("Publish")).toBeDisabled();
    expect(dialogPublish("Publish")).not.toHaveAttribute("aria-busy");
    expect(
      within(publishDialog()).queryByRole("button", { name: "Saving…" }),
    ).not.toBeInTheDocument();
  });

  it("shows the not-saved alert above the refusals while saves fail, and keeps the refusals once the save lands", async () => {
    // arrange
    answerSaves(failing);
    const user = await renderBuilder();
    await chooseLevel(user, "Intermediate");
    await advance(SAVE_DELAY_MS);
    await screen.findByRole("alert");

    // act
    await user.click(topBarPublish());

    // assert
    const dialog = publishDialog();
    const alert = within(dialog).getByRole("alert");
    const refusals = within(dialog).getByRole("list", {
      name: "Before you can publish",
    });
    expect(alert).toHaveTextContent(NOT_SAVED_IN_DIALOG);
    expect(
      alert.compareDocumentPosition(refusals) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(dialogPublish("Publish")).toBeDisabled();

    // act
    answerSaves(savedAt(FIRST_SAVE_AT));
    await user.click(
      within(dialog).getByRole("button", { name: "Try again now" }),
    );

    // assert
    await waitFor(() =>
      expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument(),
    );
    expect(
      within(dialog).getByRole("list", { name: "Before you can publish" }),
    ).toBeInTheDocument();
    expect(dialogPublish("Publish")).toBeDisabled();
  });

  it("publishes with the copy's marker and her time zone, says so, and opens the program page without the leave warning", async () => {
    // arrange
    storedView = draftView({ content: filledPlan() });
    answerSaves(savedAt(FIRST_SAVE_AT));
    answerPublish(() =>
      HttpResponse.json({
        status: "published",
        redirectTo: programPagePath(CLIENT_ID),
      }),
    );
    const user = await renderBuilder();
    await chooseLevel(user, "Intermediate");
    await advance(SAVE_DELAY_MS);
    await waitFor(() => expect(draftLine()).toHaveTextContent("· Saved"));
    await user.click(topBarPublish());

    // act
    await user.click(dialogPublish("Publish anyway"));

    // assert
    expect(
      await screen.findByRole("heading", { name: "Program page" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Version 1 published")).toBeInTheDocument();
    expect(publishRequests).toEqual([
      {
        updatedAt: FIRST_SAVE_AT,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    ]);
    expect(
      screen.queryByRole("dialog", { name: "Unsaved changes" }),
    ).not.toBeInTheDocument();
  });

  it("says Publishing… on Publish while the publication is under way", async () => {
    // arrange
    storedView = draftView({ content: filledPlan() });
    const publication = heldUntil(failing);
    answerPublish(publication.answer);
    const user = await renderBuilder();
    await user.click(topBarPublish());

    // act
    await user.click(dialogPublish("Publish anyway"));

    // assert
    const publishing = await within(publishDialog()).findByRole("button", {
      name: "Publishing…",
    });
    expect(publishing).toBeDisabled();
    expect(publishing).toHaveAttribute("aria-busy", "true");
    publication.release();
    expect(await within(publishDialog()).findByRole("alert")).toHaveTextContent(
      PUBLISH_FAILED,
    );
  });

  it.each([
    ["a request that does not complete", () => HttpResponse.error()],
    ["a server failure", failing],
    [
      "a request the server could not read",
      () =>
        new HttpResponse("The publish request could not be read.", {
          status: 400,
        }),
    ],
    [
      "no program",
      () => HttpResponse.json({ error: "no-program" }, { status: 404 }),
    ],
  ])(
    "keeps the dialog open after %s, saying publishing did not go through, with Publish anyway available again",
    async (_case, answer) => {
      // arrange
      storedView = draftView({ content: filledPlan() });
      answerPublish(answer);
      const user = await renderBuilder();
      await user.click(topBarPublish());

      // act
      await user.click(dialogPublish("Publish anyway"));

      // assert
      expect(
        await within(publishDialog()).findByRole("alert"),
      ).toHaveTextContent(PUBLISH_FAILED);
      expect(dialogPublish("Publish anyway")).toBeEnabled();
      expect(publishDialog()).toHaveAccessibleDescription(PUBLISH_DESCRIPTION);
    },
  );

  it("shows the refusals the server returned under what it says happened, and holds Publish until the dialog is closed", async () => {
    // arrange
    storedView = draftView({
      content: filledPlan(),
      now: TODAY,
      publishOpensAt: null,
    });
    const [foundation] = filledPlan().plan.blocks;
    answerPublish(() =>
      HttpResponse.json(
        {
          error: "refused",
          refusals: [
            { code: "empty-cardio-day", blockId: foundation.id },
            { code: "start-date-not-reached", opensAt: HER_START },
            { code: "coaching-ended" },
          ],
          now: TODAY,
        },
        { status: 409 },
      ),
    );
    const user = await renderBuilder();
    await user.click(topBarPublish());

    // act
    await user.click(dialogPublish("Publish anyway"));

    // assert
    const dialog = publishDialog();
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Version 1 wasn’t published. Your draft is unchanged.",
    );
    expect(
      within(
        within(dialog).getByRole("list", { name: "Before you can publish" }),
      )
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual([
      "Foundation block 1 has an empty cardio day in the next 14 days Build that cardio day, or make it a session or a rest day.",
      "Publishing opens on 13 December",
      "Her coaching has ended, so this draft can’t be published.",
    ]);
    expect(dialog).not.toHaveAccessibleDescription(PUBLISH_DESCRIPTION);
    expect(dialogPublish("Publish")).toBeDisabled();

    // act
    await user.click(
      within(dialog).getByRole("button", { name: "Keep editing" }),
    );
    await user.click(topBarPublish());

    // assert
    expect(dialogPublish("Publish anyway")).toBeEnabled();
  });

  it.each(["changed-elsewhere", "not-a-draft"])(
    "gives way to the changed-elsewhere dialog when the server answers %s, never saying publishing failed",
    async (error) => {
      // arrange
      storedView = draftView({ content: filledPlan() });
      answerPublish(refused(error));
      const user = await renderBuilder();
      await user.click(topBarPublish());

      // act
      await user.click(dialogPublish("Publish anyway"));

      // assert
      const changed = await screen.findByRole("alertdialog", {
        name: "This draft changed elsewhere",
      });
      await waitFor(() =>
        expect(
          within(changed).getByRole("button", { name: "Reload" }),
        ).toHaveFocus(),
      );
      expect(
        screen.queryByRole("dialog", { name: "Publish version 1" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText(PUBLISH_FAILED)).not.toBeInTheDocument();
      expect(draftLine()).toHaveTextContent("· Changed elsewhere");
    },
  );

  it("gives way to the changed-elsewhere dialog when a save under way is refused while it is open", async () => {
    // arrange
    storedView = draftView({ content: filledPlan() });
    answerSaves(refused("changed-elsewhere"));
    const user = await renderBuilder();
    await chooseLevel(user, "Intermediate");
    await user.click(topBarPublish());

    // act
    await advance(SAVE_DELAY_MS);

    // assert
    expect(
      await screen.findByRole("alertdialog", {
        name: "This draft changed elsewhere",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Publish version 1" }),
    ).not.toBeInTheDocument();
  });

  it("keeps focus inside, closes on Escape and hands focus back to Publish in the top bar", async () => {
    // arrange
    storedView = draftView({ content: filledPlan() });
    const user = await renderBuilder();
    await user.click(topBarPublish());

    // act
    await user.tab();
    await user.tab();
    await user.tab();

    // assert
    expect(publishDialog()).toContainElement(
      document.activeElement as HTMLElement,
    );

    // act
    await user.keyboard("{Escape}");

    // assert
    await waitFor(() => expect(topBarPublish()).toHaveFocus());
    expect(
      screen.queryByRole("dialog", { name: "Publish version 1" }),
    ).not.toBeInTheDocument();
  });
});

describe("discarding the draft", () => {
  it("offers Discard draft last in the draft actions on a phone, after the client profile", async () => {
    // arrange
    stubScreen("phone");
    const user = await renderBuilder();

    // act
    await user.click(screen.getByRole("button", { name: "Draft actions" }));

    // assert
    expect(
      (await screen.findAllByRole("menuitem")).map((item) => item.textContent),
    ).toEqual([LATEST_FORM_NAME, "Client profile", "Discard draft"]);
  });

  it("offers Discard draft alone in the draft actions on a wide screen", async () => {
    // arrange
    const user = await renderBuilder();

    // act
    await user.click(screen.getByRole("button", { name: "Draft actions" }));

    // assert
    expect(
      (await screen.findAllByRole("menuitem")).map((item) => item.textContent),
    ).toEqual(["Discard draft"]);
  });

  it("asks before discarding on Keep editing, sends nothing on Keep editing and hands focus back to the draft actions", async () => {
    // arrange
    const user = await renderBuilder();

    // act
    await openDiscardConfirmation(user);

    // assert
    const confirmation = discardConfirmation();
    expect(confirmation).toHaveAccessibleDescription(
      "Nothing has been published yet, so the whole program is deleted.",
    );
    expect(
      within(confirmation).getByRole("button", { name: "Keep editing" }),
    ).toHaveFocus();

    // act
    await user.click(
      within(confirmation).getByRole("button", { name: "Keep editing" }),
    );

    // assert
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Draft actions" }),
      ).toHaveFocus(),
    );
    expect(requestLog).toEqual([]);
  });

  it("closes on Escape and hands focus back to the draft actions", async () => {
    // arrange
    const user = await renderBuilder();
    await openDiscardConfirmation(user);

    // act
    await user.keyboard("{Escape}");

    // assert
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Draft actions" }),
      ).toHaveFocus(),
    );
  });

  it("discards with a change still unsaved: opens her page without the leave warning and sends no save afterwards", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    answerDiscard(() =>
      HttpResponse.json({
        status: "discarded",
        redirectTo: coachClientPath(CLIENT_ID),
      }),
    );
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");
    await openDiscardConfirmation(user);

    // act
    await user.click(
      within(discardConfirmation()).getByRole("button", {
        name: "Discard draft",
      }),
    );

    // assert
    expect(
      await screen.findByRole("heading", { name: "Client page" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Unsaved changes" }),
    ).not.toBeInTheDocument();
    await advance(SAVE_DELAY_MS + RETRY_INTERVAL_MS);
    expect(requestLog.slice(requestLog.indexOf("discard") + 1)).toEqual([]);
  });

  it("says Discarding… on its button while the discard is under way", async () => {
    // arrange
    const discard = heldUntil(failing);
    answerDiscard(discard.answer);
    const user = await renderBuilder();
    await openDiscardConfirmation(user);

    // act
    await user.click(
      within(discardConfirmation()).getByRole("button", {
        name: "Discard draft",
      }),
    );

    // assert
    const discarding = await within(discardConfirmation()).findByRole(
      "button",
      { name: "Discarding…" },
    );
    expect(discarding).toHaveAttribute("aria-disabled", "true");
    expect(discarding).toHaveAttribute("aria-busy", "true");
    discard.release();
    expect(
      await within(discardConfirmation()).findByRole("alert"),
    ).toHaveTextContent(DISCARD_FAILED);
  });

  it.each([
    ["a request that does not complete", () => HttpResponse.error()],
    ["a server failure", failing],
    [
      "no program",
      () => HttpResponse.json({ error: "no-program" }, { status: 404 }),
    ],
  ])(
    "keeps the confirmation open after %s, saying nothing changed, with both buttons",
    async (_case, answer) => {
      // arrange
      answerDiscard(answer);
      const user = await renderBuilder();
      await openDiscardConfirmation(user);

      // act
      await user.click(
        within(discardConfirmation()).getByRole("button", {
          name: "Discard draft",
        }),
      );

      // assert
      const confirmation = discardConfirmation();
      expect(await within(confirmation).findByRole("alert")).toHaveTextContent(
        DISCARD_FAILED,
      );
      expect(
        within(confirmation).getByRole("button", { name: "Discard draft" }),
      ).toBeEnabled();
      expect(
        within(confirmation).getByRole("button", { name: "Keep editing" }),
      ).toBeEnabled();
      expect(router.state.location.pathname).toBe(
        programBuilderPath(CLIENT_ID),
      );
    },
  );

  it("gives way to the changed-elsewhere dialog when version 1 was published on another screen, sending no waiting save, and its Reload opens the program page", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    answerDiscard(refused("not-a-draft"));
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");
    await openDiscardConfirmation(user);
    expect(requestLog).toEqual([]);

    // act
    await user.click(
      within(discardConfirmation()).getByRole("button", {
        name: "Discard draft",
      }),
    );

    // assert
    const changed = await screen.findByRole("alertdialog", {
      name: "This draft changed elsewhere",
    });
    await waitFor(() =>
      expect(
        within(changed).getByRole("button", { name: "Reload" }),
      ).toHaveFocus(),
    );
    expect(
      screen.queryByRole("dialog", { name: "Discard this draft?" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(DISCARD_FAILED)).not.toBeInTheDocument();
    await advance(SAVE_DELAY_MS + RETRY_INTERVAL_MS);
    expect(requestLog).toEqual(["discard"]);
    expect(router.state.location.pathname).toBe(programBuilderPath(CLIENT_ID));

    // act
    builderRedirect = programPagePath(CLIENT_ID);
    await user.click(within(changed).getByRole("button", { name: "Reload" }));

    // assert
    expect(
      await screen.findByRole("heading", { name: "Program page" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Unsaved changes" }),
    ).not.toBeInTheDocument();
    expect(requestLog).toEqual(["discard"]);
  });
});

describe("an ended block opened in a later draft", () => {
  const ENDED_REASON =
    "This block ended 31 December. Jane has trained it, so it can’t be changed.";
  const ENDED_BLOCK_REASON = "A block that has ended can’t be changed.";
  const TREADMILL: LibraryExercise = {
    ...BARBELL_SQUAT,
    id: "treadmill",
    name: "Treadmill",
    type: "cardio",
    unit: "time",
    pattern: null,
    primaryMuscles: [],
    secondaryMuscles: [],
    equipment: [],
  };
  const LIBRARY = [BARBELL_SQUAT, HIP_CIRCLES, TREADMILL];

  // Every session warms up with Hip Circles, squats 8 to 10 reps at 60 kg
  // and cools down; every cardio day is on the treadmill.
  function trainedPlan(blockWeeks: readonly number[] = [4, 6, 1]) {
    const plan = beginnerPlan();

    return {
      ...plan,
      plan: {
        blocks: plan.plan.blocks.map((block, index) => ({
          ...block,
          weeks: blockWeeks[index],
          sessions: block.sessions.map((session) => ({
            ...session,
            warmUp: {
              items: [
                {
                  id: `${session.id}-warm-up`,
                  exerciseId: HIP_CIRCLES.id,
                  sets: 1,
                  reps: { min: 10, max: 10 },
                },
              ],
            },
            coolDown: {
              enabled: true,
              items: [
                {
                  id: `${session.id}-cool-down`,
                  exerciseId: HIP_CIRCLES.id,
                  seconds: 45,
                },
              ],
            },
            rows: [
              {
                id: `${session.id}-row`,
                exerciseId: BARBELL_SQUAT.id,
                slot: "A" as const,
                startSets: [
                  {
                    id: `${session.id}-set`,
                    kind: "working" as const,
                    start: { reps: { min: 8, max: 10 }, rir: 3, weightKg: 60 },
                  },
                ],
                restSeconds: 90,
                lastSetTechnique: "none" as const,
                substitutions: [],
                progression: { kind: "double" as const },
                cues: "",
                touched: [],
              },
            ],
          })),
          cardioSessions: block.cardioSessions.map((cardio) => ({
            ...cardio,
            segments: cardio.segments.map((segment) => ({
              ...segment,
              exerciseId: TREADMILL.id,
            })),
          })),
        })),
      },
    };
  }

  function trainedDraft(
    now: string,
    overrides: Partial<Pick<LaterDraft, "content" | "libraryExercises">> = {},
  ): ProgramDraftView {
    const draft = laterDraft(now, {
      content: trainedPlan(),
      libraryExercises: LIBRARY,
      ...overrides,
    });

    return draft.state === "draft"
      ? {
          ...draft,
          publishedPlan: draft.publishedPlan && {
            ...draft.publishedPlan,
            blocks: trainedPlan().plan.blocks,
          },
        }
      : draft;
  }

  async function openBlock(
    user: ReturnType<typeof userEvent.setup>,
    position: number,
    type: string,
  ) {
    await user.click(railEntry(new RegExp(`^${position}\\s?${type}`)));
    await screen.findByRole("heading", {
      level: 1,
      name: `Block ${position} · ${type}`,
    });
  }

  function editor(): HTMLElement {
    return screen.getByRole("main", { name: "Program editor" });
  }

  function weekHeading(): HTMLElement {
    return within(editor()).getByRole("heading", {
      level: 3,
      name: /^Week \d+ of \d+$/,
    });
  }

  function arrow(name: "Previous week" | "Next week"): HTMLElement {
    return within(editor()).getByRole("button", { name });
  }

  function chosenDay(): HTMLElement {
    return within(editor()).getByRole("tab", { selected: true });
  }

  function dayPanel(): HTMLElement {
    return within(editor()).getByRole("tabpanel");
  }

  function announced(text: string): boolean {
    return screen
      .getAllByRole("status")
      .some((region) => region.textContent === text);
  }

  it("says why the block cannot change and describes its heading by it", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY);
    const user = await renderBuilder();

    // act
    await openBlock(user, 1, "Foundation");

    // assert
    expect(within(editor()).getByText(ENDED_REASON)).toBeInTheDocument();
    expect(
      within(editor()).getByRole("heading", { level: 2, name: "Foundation" }),
    ).toHaveAccessibleDescription(ENDED_REASON);
    expect(within(editor()).getAllByRole("heading", { level: 2 })).toHaveLength(
      1,
    );
  });

  it("drops the reason from the heading's description while the header is collapsed, as the strip is gone", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY);
    const user = await renderBuilder();
    await openBlock(user, 1, "Foundation");
    const scroller = editor();

    // act
    scroller.scrollTop = 200;
    await act(async () => {
      scroller.dispatchEvent(new Event("scroll"));
    });

    // assert
    expect(
      within(editor()).getByRole("button", { name: "Block settings" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(within(editor()).queryByText(ENDED_REASON)).not.toBeInTheDocument();
    const heading = within(editor()).getByRole("heading", {
      level: 2,
      name: "Foundation",
    });
    expect(heading).not.toHaveAttribute("aria-describedby");
  });

  it("offers nothing that edits the block", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY);
    const user = await renderBuilder();

    // act
    await openBlock(user, 1, "Foundation");

    // assert
    for (const role of [
      "textbox",
      "spinbutton",
      "combobox",
      "checkbox",
      "switch",
    ] as const) {
      expect(within(editor()).queryAllByRole(role)).toEqual([]);
    }
    expect(within(editor()).queryAllByRole("button", { name: /^Add/ })).toEqual(
      [],
    );
    expect(
      within(editor())
        .getAllByRole("button", { name: /actions$/ })
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Block actions"]);
    expect(editor().querySelector("[data-drag-handle]")).toBeNull();
    expect(
      within(editor()).queryAllByRole("button", { name: /^Reorder/ }),
    ).toEqual([]);
    expect(
      screen.queryByRole("button", { name: "Exercise library" }),
    ).not.toBeInTheDocument();
  });

  it("reads each setting as its label and its value", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY);
    const user = await renderBuilder();

    // act
    await openBlock(user, 1, "Foundation");

    // assert
    const record = within(editor()).getByText("Weeks").closest("dl");
    if (!record) throw new Error("The settings are not a description list");
    const settings = within(record);
    expect(
      settings.getAllByRole("term").map((term) => term.textContent),
    ).toEqual([
      "Weeks",
      "Calibration",
      "Split",
      "Training days",
      "Split name",
      "Target",
      "Daily steps",
    ]);
    expect(
      settings
        .getAllByRole("definition")
        .map((definition) => definition.textContent),
    ).toEqual([
      "4 weeks",
      "Calibration week: off",
      "Full Body",
      "3 days",
      "Full Body",
      "60 min",
      "6,000",
    ]);
  });

  it("opens on its last week with that week's dates, its days and the first training day", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY);
    const user = await renderBuilder();

    // act
    await openBlock(user, 1, "Foundation");

    // assert
    expect(weekHeading()).toHaveTextContent("Week 4 of 4");
    expect(within(editor()).getByText("25–31 Dec")).toBeInTheDocument();
    expect(arrow("Next week")).toBeDisabled();
    expect(arrow("Previous week")).toBeEnabled();
    expect(
      within(editor()).getByRole("tablist", { name: "Days of week 4" }),
    ).toBeInTheDocument();
    expect(chosenDay()).toHaveTextContent(/Fri/);
    expect(
      within(dayPanel()).getByRole("heading", {
        level: 3,
        name: "Full Body C",
      }),
    ).toBeInTheDocument();
  });

  it("shows the chosen session's warm-up, its exercises with their sets, reps, RIR and rest, and its cool-down", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY);
    const user = await renderBuilder();

    // act
    await openBlock(user, 1, "Foundation");

    // assert
    const panel = dayPanel();
    expect(within(panel).getByText("Warm-up")).toBeInTheDocument();
    expect(within(panel).getByText("Cool-down")).toBeInTheDocument();
    expect(
      within(panel).getAllByRole("button", { name: "Hip Circles" }),
    ).toHaveLength(2);
    expect(
      within(panel).getByRole("button", { name: "Barbell Back Squat" }),
    ).toBeInTheDocument();
    const sets = within(panel).getByRole("table", {
      name: "Sets for Barbell Back Squat",
    });
    expect(sets).toHaveTextContent("RepsRIRWeight");
    expect(sets).toHaveTextContent("8–10365 kg");
    expect(panel).toHaveTextContent("Rest1:30");
    expect(panel).toHaveTextContent(/Cool-down.*Hip Circlescues45 s$/);
  });

  it("shows a cardio day's segments", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY);
    const user = await renderBuilder();
    await openBlock(user, 1, "Foundation");

    // act
    await user.click(
      within(editor()).getAllByRole("tab", { name: /Easy cardio/ })[0],
    );

    // assert
    const panel = dayPanel();
    expect(
      within(panel).getByRole("heading", { level: 3, name: "Easy cardio" }),
    ).toBeInTheDocument();
    expect(panel).toHaveTextContent("Treadmill");
    expect(panel).toHaveTextContent("30 min");
  });

  it("steps back a week on the same weekday by pointer, keeping focus on the arrow and announcing the week", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY);
    const user = await renderBuilder();
    await openBlock(user, 1, "Foundation");

    // act
    await user.click(arrow("Previous week"));

    // assert
    expect(weekHeading()).toHaveTextContent("Week 3 of 4");
    expect(within(editor()).getByText("18–24 Dec")).toBeInTheDocument();
    expect(chosenDay()).toHaveTextContent(/Fri/);
    expect(arrow("Previous week")).toHaveFocus();
    await waitFor(() => expect(announced("Week 3 of 4")).toBe(true));
  });

  it("steps back a week by keyboard, keeping focus on the arrow", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY);
    const user = await renderBuilder();
    await openBlock(user, 1, "Foundation");
    arrow("Previous week").focus();

    // act
    await user.keyboard("{Enter}");

    // assert
    expect(weekHeading()).toHaveTextContent("Week 3 of 4");
    expect(arrow("Previous week")).toHaveFocus();
    await waitFor(() => expect(announced("Week 3 of 4")).toBe(true));
  });

  it("moves focus to the week heading when the first week disables the arrow", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY);
    const user = await renderBuilder();
    await openBlock(user, 1, "Foundation");
    await user.click(arrow("Previous week"));
    await user.click(arrow("Previous week"));

    // act
    await user.click(arrow("Previous week"));

    // assert
    expect(weekHeading()).toHaveTextContent("Week 1 of 4");
    expect(arrow("Previous week")).toBeDisabled();
    expect(weekHeading()).toHaveFocus();
  });

  it("reads each week's own sets", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY);
    const user = await renderBuilder();
    await openBlock(user, 1, "Foundation");
    const lastWeek = within(dayPanel()).getByRole("table").textContent;

    // act
    await user.click(arrow("Previous week"));

    // assert
    const weekBefore = within(dayPanel()).getByRole("table").textContent;
    expect(lastWeek).toContain("65 kg");
    expect(weekBefore).not.toContain("65 kg");
    expect(weekBefore).not.toEqual(lastWeek);
  });

  it("opens a week without a training day on its first day, as Rest", async () => {
    // arrange
    const content = trainedPlan();
    const [foundation, ...rest] = content.plan.blocks;
    storedView = trainedDraft(FOURTH_JANUARY, {
      content: {
        ...content,
        plan: {
          blocks: [
            {
              ...foundation,
              calendar: {
                mon: { kind: "rest" },
                tue: { kind: "rest" },
                wed: { kind: "rest" },
                thu: { kind: "rest" },
                fri: { kind: "rest" },
                sat: { kind: "rest" },
                sun: { kind: "rest" },
              },
            },
            ...rest,
          ],
        },
      },
    });
    const user = await renderBuilder();

    // act
    await openBlock(user, 1, "Foundation");

    // assert
    expect(
      within(editor()).getByRole("tablist", { name: "Days of week 4" }),
    ).toBeInTheDocument();
    expect(chosenDay()).toHaveTextContent(/Fri/);
    expect(
      within(dayPanel()).getByRole("heading", { level: 3, name: "Rest" }),
    ).toBeInTheDocument();
    expect(
      within(editor()).queryByText("No sessions this week."),
    ).not.toBeInTheDocument();
  });

  it("opens a rest day of an ended block", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY);
    const user = await renderBuilder();
    await openBlock(user, 1, "Foundation");

    // act
    await user.click(within(editor()).getAllByRole("tab", { name: /Rest/ })[0]);

    // assert
    expect(
      within(dayPanel()).getByRole("heading", { level: 3, name: "Rest" }),
    ).toBeInTheDocument();
  });

  it("reads a one-week block without arrows and without the deload hint", async () => {
    // arrange
    storedView = trainedDraft(TENTH_MARCH);
    const user = await renderBuilder();

    // act
    await openBlock(user, 3, "Deload");

    // assert
    expect(weekHeading()).toHaveTextContent("Week 1 of 1");
    expect(
      within(editor()).queryByRole("button", { name: "Previous week" }),
    ).not.toBeInTheDocument();
    expect(
      within(editor()).queryByRole("button", { name: "Next week" }),
    ).not.toBeInTheDocument();
    expect(
      within(editor()).queryByText("A deload is always 1 week"),
    ).not.toBeInTheDocument();
  });

  it("reads a block whose published length the draft changed without dates, counting the draft's weeks", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY, {
      content: trainedPlan([6, 6, 1]),
    });
    const user = await renderBuilder();

    // act
    await openBlock(user, 1, "Foundation");

    // assert
    expect(weekHeading()).toHaveTextContent("Week 6 of 6");
    expect(weekHeading().parentElement).toHaveTextContent(/^Week 6 of 6$/);
    const days = within(
      within(editor()).getByRole("tablist", { name: "Days of week 6" }),
    ).getAllByRole("tab");
    expect(days[0]).toHaveTextContent(/^Mon/);
    for (const day of days) expect(day).not.toHaveTextContent(/\d/);
    expect(dayPanel()).toHaveTextContent(/^Monday[^\d]/);
  });

  it("keeps a held block on its published week when the draft lengthened the block before it", async () => {
    // arrange
    storedView = trainedDraft(TENTH_MARCH, {
      content: trainedPlan([6, 6, 1]),
    });
    const user = await renderBuilder();

    // act
    await openBlock(user, 2, "Hypertrophy");

    // assert
    expect(weekHeading()).toHaveTextContent("Week 6 of 6");
    expect(within(editor()).getByText("5–11 Feb")).toBeInTheDocument();
    expect(within(editor()).queryByText("19–25 Feb")).not.toBeInTheDocument();
  });

  it("marks an archived exercise and still opens its details from its name", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY, {
      libraryExercises: [
        { ...BARBELL_SQUAT, archived: true },
        HIP_CIRCLES,
        TREADMILL,
      ],
    });
    const user = await renderBuilder();
    await openBlock(user, 1, "Foundation");
    const name = within(dayPanel()).getByRole("button", {
      name: "Barbell Back Squat",
    });

    // act
    await user.click(name);

    // assert
    expect(name).toHaveAccessibleDescription(/^archived/);
    expect(
      await screen.findByRole("dialog", { name: "Barbell Back Squat" }),
    ).toHaveTextContent("Drive through the floor");
  });

  it("keeps every block action unavailable, each with its reason", async () => {
    // arrange
    storedView = trainedDraft(FOURTH_JANUARY);
    const user = await renderBuilder();
    await openBlock(user, 1, "Foundation");

    await user.click(
      within(editor()).getByRole("button", { name: "Block actions" }),
    );
    const reset = await screen.findByRole("menuitem", {
      name: "Reset to split",
    });
    const remove = screen.getByRole("menuitem", { name: "Remove block" });

    // act
    await user.click(reset);

    // assert
    expect(reset).toHaveAttribute("aria-disabled", "true");
    expect(reset).toHaveAccessibleDescription(ENDED_BLOCK_REASON);

    // act
    await user.click(remove);

    // assert
    expect(remove).toHaveAttribute("aria-disabled", "true");
    expect(remove).toHaveAccessibleDescription(STARTED_BLOCK_REASON);
  });

  it("sends no save request for anything done in the block", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = trainedDraft(FOURTH_JANUARY);
    const user = await renderBuilder();
    await openBlock(user, 1, "Foundation");

    // act
    await user.click(arrow("Previous week"));
    await user.click(
      within(editor()).getAllByRole("tab", { name: /Easy cardio/ })[0],
    );
    await user.click(
      within(editor()).getByRole("button", { name: "Block actions" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "Reset to split" }),
    );
    await user.click(screen.getByRole("menuitem", { name: "Remove block" }));
    await user.keyboard("{Escape}");
    await advance(SAVE_DELAY_MS + RETRY_INTERVAL_MS);

    // assert
    expect(saveRequests).toEqual([]);
  });

  it("opens all three blocks to be read once the plan has run out, and still offers a new block", async () => {
    // arrange
    storedView = trainedDraft(TENTH_MARCH);
    const user = await renderBuilder();

    for (const [position, type] of [
      [1, "Foundation"],
      [2, "Hypertrophy"],
      [3, "Deload"],
    ] as const) {
      // act
      await openBlock(user, position, type);

      // assert
      expect(within(editor()).queryAllByRole("combobox")).toEqual([]);
      expect(
        within(editor()).getByText(/^This block ended/),
      ).toBeInTheDocument();
    }
    expect(
      within(sectionList()).getByRole("button", { name: "Add block" }),
    ).toBeEnabled();
  });
});

describe("the client's latest check-in form beside the draft", () => {
  const WITH_LIBRARY = {
    libraryExercises: [BARBELL_SQUAT, HIP_CIRCLES],
    libraryEquipment: ["Barbell" as const],
  };

  function formToggle(): HTMLElement {
    return screen.getByRole("button", { name: LATEST_FORM_NAME });
  }

  function libraryToggle(): HTMLElement {
    return screen.getByRole("button", { name: "Exercise library" });
  }

  function formPane(): HTMLElement | null {
    return screen.queryByRole("complementary", { name: LATEST_FORM_NAME });
  }

  function libraryPane(): HTMLElement | null {
    return screen.queryByRole("complementary", { name: "Exercise library" });
  }

  function modeTab(name: "Structure" | "Texts"): HTMLElement {
    return within(
      screen.getByRole("complementary", { name: "Program outline" }),
    ).getByRole("tab", { name });
  }

  async function switchTo(
    user: ReturnType<typeof userEvent.setup>,
    mode: "Structure" | "Texts",
  ) {
    await user.click(modeTab(mode));
    await waitFor(() =>
      expect(modeTab(mode)).toHaveAttribute("aria-selected", "true"),
    );
  }

  async function shownForm(
    role: "complementary" | "dialog",
  ): Promise<HTMLElement> {
    const panel = await screen.findByRole(role, { name: LATEST_FORM_NAME });
    await within(panel).findByRole("heading", { name: "Training" });
    await waitFor(() => expect(recordedOpenings).toBe(1));

    return panel;
  }

  async function openFormPane(user: ReturnType<typeof userEvent.setup>) {
    await user.click(formToggle());

    return shownForm("complementary");
  }

  beforeEach(() => {
    answerLatestForm(LATEST_FORM);
  });

  it("reads no check-in form and records no opening until the coach opens it", async () => {
    // arrange
    storedView = draftView(WITH_LIBRARY);
    const user = await renderBuilder();

    // act
    await openHypertrophyBlock(user);
    await user.hover(formToggle());
    formToggle().focus();
    await advance(SAVE_DELAY_MS);

    // assert
    expect(formToggle()).toHaveAttribute("aria-pressed", "false");
    expect(formPane()).toBeNull();
    expect([latestFormReads, recordedOpenings]).toEqual([0, 0]);
  });

  it("opens beside an open block in the library's place, and gives the place back on closing", async () => {
    // arrange
    storedView = draftView(WITH_LIBRARY);
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    expect(libraryPane()).toBeInTheDocument();

    // act
    const pane = await openFormPane(user);

    // assert
    expect(
      within(pane).getByText(/^Sent Tuesday, 8 December 2026 at /),
    ).toBeInTheDocument();
    expect(within(pane).getAllByText("Left knee")).not.toHaveLength(0);
    expect(formToggle()).toHaveAttribute("aria-pressed", "true");
    expect(formToggle()).toHaveFocus();
    expect(libraryToggle()).toHaveAttribute("aria-pressed", "false");
    expect(libraryPane()).toBeNull();

    // act
    await user.click(formToggle());

    // assert
    expect(formPane()).toBeNull();
    expect(formToggle()).toHaveAttribute("aria-pressed", "false");
    expect(libraryToggle()).toHaveAttribute("aria-pressed", "true");
    expect(libraryPane()).toBeInTheDocument();
  });

  it("leaves a library the coach had collapsed collapsed on closing", async () => {
    // arrange
    storedView = draftView(WITH_LIBRARY);
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    await user.click(libraryToggle());
    await openFormPane(user);

    // act
    await user.click(formToggle());

    // assert
    expect(formPane()).toBeNull();
    expect(libraryPane()).toBeNull();
    expect(libraryToggle()).toHaveAttribute("aria-pressed", "false");
  });

  it("opens beside the texts, where there is no library", async () => {
    // arrange
    const user = await renderBuilder();
    await switchTo(user, "Texts");

    // act
    const pane = await openFormPane(user);

    // assert
    expect(pane).toBeInTheDocument();
    expect(formToggle()).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.queryByRole("button", { name: "Exercise library" }),
    ).not.toBeInTheDocument();

    // act
    await user.click(formToggle());

    // assert
    expect(formPane()).toBeNull();
    expect(formToggle()).toHaveAttribute("aria-pressed", "false");
  });

  it("gives its place to the library opened from the library's control", async () => {
    // arrange
    storedView = draftView(WITH_LIBRARY);
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    await openFormPane(user);

    // act
    await user.click(libraryToggle());

    // assert
    expect(libraryPane()).toBeInTheDocument();
    expect(libraryToggle()).toHaveAttribute("aria-pressed", "true");
    expect(formPane()).toBeNull();
    expect(formToggle()).toHaveAttribute("aria-pressed", "false");
  });

  it("gives its place to a collapsed library opened from the library's control", async () => {
    // arrange
    storedView = draftView(WITH_LIBRARY);
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    await user.click(libraryToggle());
    await openFormPane(user);

    // act
    await user.click(libraryToggle());

    // assert
    expect(libraryPane()).toBeInTheDocument();
    expect(formPane()).toBeNull();
  });

  it("gives its place to the library opened from a place in the open session", async () => {
    // arrange
    storedView = draftView(WITH_LIBRARY);
    const user = await renderBuilder();
    await openHypertrophyBlock(user);
    await openFormPane(user);

    // act
    await user.click(
      screen.getByRole("button", { name: "Add exercise to warm-up" }),
    );

    // assert
    expect(libraryPane()).toBeInTheDocument();
    expect(formPane()).toBeNull();
    expect(formToggle()).toHaveAttribute("aria-pressed", "false");
  });

  it("stays open across a switch between Structure and Texts, read and recorded once", async () => {
    // arrange
    const user = await renderBuilder();
    const pane = await openFormPane(user);

    // act
    await switchTo(user, "Texts");
    const onTexts = formPane();
    await switchTo(user, "Structure");
    await advance(SAVE_DELAY_MS);

    // assert
    expect(onTexts).toBe(pane);
    expect(formPane()).toBe(pane);
    expect(formToggle()).toHaveAttribute("aria-pressed", "true");
    expect([latestFormReads, recordedOpenings]).toEqual([1, 1]);
  });

  it("lists it in a phone's draft actions between the exercise library and the client profile", async () => {
    // arrange
    stubScreen("phone");
    storedView = draftView(WITH_LIBRARY);
    const user = await renderBuilder();
    await openHypertrophyBlock(user);

    // act
    await user.click(screen.getByRole("button", { name: "Draft actions" }));

    // assert
    expect(
      (await screen.findAllByRole("menuitem")).map((item) => item.textContent),
    ).toEqual([
      "Exercise library",
      LATEST_FORM_NAME,
      "Client profile",
      "Discard draft",
    ]);
  });

  it("opens over the draft from a phone's draft actions and returns focus there on closing", async () => {
    // arrange
    stubScreen("phone");
    const user = await renderBuilder();
    const draftActions = screen.getByRole("button", { name: "Draft actions" });
    await user.click(draftActions);

    // act
    await user.click(
      await screen.findByRole("menuitem", { name: LATEST_FORM_NAME }),
    );

    // assert
    const drawer = await shownForm("dialog");
    expect(
      within(drawer).getByRole("group", { name: LATEST_FORM_NAME }),
    ).toHaveFocus();

    // act
    await user.keyboard("{Escape}");

    // assert
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: LATEST_FORM_NAME }),
      ).not.toBeInTheDocument(),
    );
    expect(draftActions).toHaveFocus();
  });

  it("keeps and saves a change made before opening, and never reads the draft again though the opening was recorded", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder();
    await chooseLevel(user, "Intermediate");

    // act
    await openFormPane(user);
    await user.click(formToggle());
    await advance(SAVE_DELAY_MS);

    // assert
    expect(formPane()).toBeNull();
    expect(screen.getByRole("combobox", { name: "Level" })).toHaveTextContent(
      "Intermediate",
    );
    await waitFor(() =>
      expect(draftLine()).toHaveTextContent("Jane Doe · v1 draft · Saved"),
    );
    expect(saveRequests).toEqual([
      expect.objectContaining({ level: "intermediate", updatedAt: OPENED_AT }),
    ]);
    expect(builderOpenings).toBe(1);
  });

  it("downloads a file while a change is unsaved, without asking about leaving", async () => {
    // arrange
    answerSaves(failing);
    const user = await renderBuilder();
    await chooseLevel(user, "Advanced");
    await advance(SAVE_DELAY_MS);
    await screen.findByText(FAILED_SAVE_SENTENCE);
    const pane = await openFormPane(user);
    const download = within(pane).getByRole("link", {
      name: "Download log-week-10.pdf",
    });
    const downloads = vi.fn((event: MouseEvent) => event.preventDefault());
    download.addEventListener("click", downloads);

    // act
    await user.click(download);

    // assert
    expect(downloads).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole("dialog", { name: "Unsaved changes" }),
    ).not.toBeInTheDocument();
    expect(formPane()).toBe(pane);
    expect(screen.getByRole("combobox", { name: "Level" })).toHaveTextContent(
      "Advanced",
    );
  });

  it("stays open as a drawer when the window narrows below the pane's width, without reading the form or reporting its opening again", async () => {
    // arrange
    const screenWidth = stubResizableScreen();
    const user = await renderBuilder();
    await openFormPane(user);

    // act
    await screenWidth.narrow();

    // assert
    const drawer = await screen.findByRole("dialog", {
      name: LATEST_FORM_NAME,
    });
    expect(
      within(drawer).getByRole("heading", { name: "Training" }),
    ).toBeInTheDocument();
    expect(formPane()).toBeNull();
    await advance(SAVE_DELAY_MS);
    expect([latestFormReads, recordedOpenings]).toEqual([1, 1]);
  });

  it("is offered for a client whose coaching has ended", async () => {
    // arrange
    storedView = draftView({ coachingEnded: true });
    const user = await renderBuilder();

    // act
    const pane = await openFormPane(user);

    // assert
    expect(pane).toBeInTheDocument();
  });

  it("says she has sent no form yet, recording no opening", async () => {
    // arrange
    answerLatestForm({ state: "none-sent" });
    const user = await renderBuilder();

    // act
    await user.click(formToggle());

    // assert
    expect(
      await screen.findByText("She has not sent a check-in form yet."),
    ).toBeInTheDocument();
    expect(recordedOpenings).toBe(0);
  });
});

function topBarPublish(): HTMLElement {
  return within(screen.getByRole("banner")).getByRole("button", {
    name: "Publish",
  });
}

// Hidden from the accessibility tree too, so it is found behind a modal dialog.
function draftReviewCount(): HTMLElement {
  return within(screen.getByRole("banner", { hidden: true })).getByRole(
    "button",
    { name: / worth a look$/, hidden: true },
  );
}

function publishDialog(): HTMLElement {
  return screen.getByRole("dialog", { name: "Publish version 1" });
}

function dialogPublish(label: "Publish" | "Publish anyway"): HTMLElement {
  return within(publishDialog()).getByRole("button", { name: label });
}

function discardConfirmation(): HTMLElement {
  return screen.getByRole("dialog", { name: "Discard this draft?" });
}

async function openDiscardConfirmation(
  user: ReturnType<typeof userEvent.setup>,
) {
  await user.click(screen.getByRole("button", { name: "Draft actions" }));
  await user.click(
    await screen.findByRole("menuitem", { name: "Discard draft" }),
  );
  await screen.findByRole("dialog", { name: "Discard this draft?" });
}

async function enterShare(
  user: ReturnType<typeof userEvent.setup>,
  macro: string,
  share: string,
) {
  const field = screen.getByRole("textbox", { name: `${macro} share` });
  await user.clear(field);
  await user.type(field, share);
  await user.tab();
}

async function tabTo(
  user: ReturnType<typeof userEvent.setup>,
  target: HTMLElement,
) {
  for (let press = 0; press < 30 && document.activeElement !== target;) {
    press += 1;
    await user.tab();
  }
}

function savedBlocks(request: SaveRequestBody): Block[] {
  return request.content.plan.blocks;
}

function firstListedSession(block: Block): Session {
  const plan = BlockEditing.listedPlans(block).find(
    (listed) => listed.kind === "session",
  );
  if (plan?.kind !== "session") throw new Error("The block lists no session");

  return plan.session;
}

function sessionsHolding(block: Block, exerciseId: string): string[] {
  return block.sessions
    .filter((session) =>
      session.rows.some((row) => row.exerciseId === exerciseId),
    )
    .map((session) => session.id);
}

async function openHypertrophyBlock(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    within(sectionList()).getByRole("button", { name: /^2\s?Hypertrophy/ }),
  );
  await screen.findByRole("heading", {
    level: 1,
    name: "Block 2 · Hypertrophy",
  });
}

function unloadIsHeld(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);

  return event.defaultPrevented;
}

async function removeFirstBlock(
  user: ReturnType<typeof userEvent.setup>,
  type: string,
) {
  await user.click(
    screen.getByRole("button", { name: `Remove block 1, ${type}` }),
  );
  const confirm = screen.queryByRole("button", { name: "Remove block" });
  if (confirm) await user.click(confirm);
}

function railEntry(name: RegExp): HTMLElement {
  return within(sectionList()).getByRole("button", { name });
}

function overviewOpener(position: number, type: string): HTMLElement {
  return screen.getByRole("button", {
    name: new RegExp(`^Open block ${position}, ${type}:`),
  });
}

function openButtonOrder(): string[] {
  return screen
    .getAllByRole("button", { name: /^Open block \d+, / })
    .map(
      (button) =>
        /^Open block \d+, (\w+):/.exec(button.textContent ?? "")?.[1] ?? "",
    );
}

function sectionList(): HTMLElement {
  return screen.getByRole("navigation", { name: "Program sections" });
}

function draftLine(): HTMLElement {
  return screen.getByText(/^Jane Doe · v1 draft/);
}

async function advance(milliseconds: number) {
  await act(() => vi.advanceTimersByTimeAsync(milliseconds));
}

async function chooseOption(
  user: ReturnType<typeof userEvent.setup>,
  field: string,
  option: string,
) {
  await user.click(screen.getByRole("combobox", { name: field }));
  await user.click(await screen.findByRole("option", { name: option }));
}

function chooseLevel(user: ReturnType<typeof userEvent.setup>, level: string) {
  return chooseOption(user, "Level", level);
}

function chooseLanguage(
  user: ReturnType<typeof userEvent.setup>,
  language: string,
) {
  return chooseOption(user, "Language", language);
}

async function renderBuilder({
  hash = "",
  ...options
}: RenderOptions & { hash?: string } = {}) {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  router = createMemoryRouter(
    [
      {
        Component: ProgramBuilderRoute,
        loader: (args: LoaderFunctionArgs) => {
          builderOpenings += 1;

          return openBuilder({
            ...args,
            serverLoader: (async () =>
              builderRedirect
                ? redirect(builderRedirect)
                : storedView) as ClientLoaderFunctionArgs["serverLoader"],
          });
        },
        path: `/coach/${PROGRAM_BUILDER_ROUTE_SEGMENT}`,
        shouldRevalidate,
      },
      {
        loader: frameworkModeLoader(readLatestForm),
        path: `/${COACH_LATEST_CHECK_IN_FORM_API_ROUTE}`,
        shouldRevalidate: latestFormIsReadOnOpening,
      },
      {
        action: frameworkModeAction(recordOpening),
        path: `/${COACH_CHECK_IN_FORM_OPENING_API_ROUTE}`,
      },
      {
        Component: () => <h1>Client page</h1>,
        path: "/coach/clients/:clientId",
      },
      {
        Component: () => <h1>Profile page</h1>,
        path: "/coach/clients/:clientId/profile",
      },
      {
        Component: () => <h1>Program page</h1>,
        path: "/coach/clients/:clientId/program",
      },
      {
        action: frameworkModeAction(publishProgram),
        path: TRAINING_PROGRAMS_API_PATHS.programPublication,
      },
      {
        action: frameworkModeAction(discardDraft),
        path: TRAINING_PROGRAMS_API_PATHS.programDraftDiscard,
      },
      {
        action: frameworkModeAction(ownFormulasAction),
        path: TRAINING_PROGRAMS_API_PATHS.ownFormulas,
      },
      {
        action: frameworkModeAction(ownFormulaAction),
        path: TRAINING_PROGRAMS_API_PATHS.ownFormula,
      },
      {
        Component: () => <h1>Exercise page</h1>,
        path: "/coach/training/exercises/:exerciseId",
      },
    ],
    { initialEntries: [`${programBuilderPath(CLIENT_ID)}${hash}`] },
  );

  render(
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>,
    options,
  );
  await screen.findAllByRole("heading", { level: 1 });

  return user;
}
