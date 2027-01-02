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
import {
  createMemoryRouter,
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

import { clientAction as publishProgram } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/program-publication";
import {
  PROGRAM_BUILDER_ROUTE_SEGMENT,
  programBuilderPath,
  programDraftSavePath,
  programPagePath,
  programPublicationPath,
  programTextsPath,
  TRAINING_PROGRAMS_API_PATHS,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import { documentWordingOf } from "~/bounded-contexts/programs/training-programs/public/document-wording";
import { documentTitleOf } from "~/bounded-contexts/programs/training-programs/public/program-document";
import type { ProgramDraftView } from "~/bounded-contexts/programs/training-programs/public/program-draft";
import {
  ProgramSuggestions,
  type Block,
  type BlockSetup,
  type ExerciseRow,
  type LibraryExercise,
  type ProgramContent,
  SplitTemplate,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { parseTemplate } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-text";
import { templateText } from "~/bounded-contexts/programs/training-programs/domain/program/program-templates";
import { standardGuideTexts } from "~/bounded-contexts/programs/training-programs/domain/program/program-texts";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";
import { Toaster } from "~/shared/design-system/toast";
import { viewerIsIn } from "~test-support/program-reader";

import ProgramBuilderRoute, {
  clientLoader as openBuilder,
  shouldRevalidate,
} from "~/surfaces/coach-portal/pages/client-program-builder/client-program-builder";

type DraftView = Extract<ProgramDraftView, { state: "draft" }>;
type User = ReturnType<typeof userEvent.setup>;

const CLIENT_ID = "c1";
const SAVE_DELAY_MS = 800;
const RETRY_INTERVAL_MS = 15_000;
const TIME_ZONE = "Europe/Bucharest";
const OPENED_AT = "2026-12-16T12:00:00.000Z";
const FIRST_SAVE_AT = "2026-12-16T12:01:00.000Z";
const SAVED_ELSEWHERE_AT = "2026-12-16T12:05:00.000Z";
const PUBLISHED_AT = "2026-12-04T12:00:00.000Z";
const SIXTEENTH_DECEMBER = "2026-12-16T12:00:00.000Z";
const FOURTH_JANUARY = "2027-01-04T12:00:00.000Z";
const TENTH_MARCH = "2027-03-10T12:00:00.000Z";
const FOCUS = "Focus until the next check-in";
const CHANGED = "Changed from the standard text";
const RESET = "Reset to standard text";
const NOTICE = "Standard text restored";
const OWN_WARM_UP = "Ten minutes on the bike.";
const WARM_UP_STANDARD = templateText("warmUp", "en");
const FOUNDATION_TITLE = parseTemplate(
  templateText("block.foundation", "en"),
).title;
const HYPERTROPHY_TITLE = parseTemplate(
  templateText("block.hypertrophy", "en"),
).title;
const FULL_BODY_B_SUPERSET =
  "Full Body B supersets two exercises on the same muscle.";

const CLIENT = {
  clientId: CLIENT_ID,
  firstName: "Ana",
  lastName: "Popescu",
  gender: "female",
} as const;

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
  secondaryMuscles: ["Glutes"],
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

const [FOUNDATION_ID, HYPERTROPHY_ID] = beginnerPlan().plan.blocks.map(
  (block) => block.id,
);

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

function filledPlan(): ProgramContent {
  const plan = beginnerPlan();

  return { ...plan, plan: { blocks: plan.plan.blocks.map(filledBlock) } };
}

function supersetInFullBodyB(content: ProgramContent): ProgramContent {
  const blocks = content.plan.blocks.map((block, index) => {
    if (index !== 1) return block;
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
  });

  return { ...content, plan: { blocks } };
}

function draftView(overrides: Partial<DraftView> = {}): DraftView {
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

// Version 2 started from the beginner plan published on 4 December 2026.
function laterDraft(now: string, overrides: Partial<DraftView> = {}) {
  return draftView({
    versionNumber: 2,
    now,
    dayOne: PUBLISHED_AT,
    publishedPlan: {
      versionNumber: 1,
      publishedAt: PUBLISHED_AT,
      dayOne: PUBLISHED_AT,
      blocks: beginnerPlan().plan.blocks,
    },
    ...overrides,
  });
}

type SaveRequestBody = {
  language: string;
  content: ProgramContent;
  guideTexts: Record<string, string>;
  changeNote: string;
};

const server = setupServer();
let router: ReturnType<typeof createMemoryRouter>;
const saveRequests: SaveRequestBody[] = [];
const requestLog: string[] = [];
let storedView: ProgramDraftView = draftView();
let draftReads = 0;

function answerSaves(answer: () => Response | Promise<Response>) {
  server.use(
    http.put(`*${programDraftSavePath(CLIENT_ID)}`, async ({ request }) => {
      saveRequests.push((await request.json()) as SaveRequestBody);
      requestLog.push("save");

      return answer();
    }),
  );
}

function answerPublish(answer: () => Response) {
  server.use(
    http.post(`*${programPublicationPath(CLIENT_ID)}`, () => {
      requestLog.push("publish");

      return answer();
    }),
  );
}

function savedAt(updatedAt: string) {
  return () => HttpResponse.json({ status: "saved", updatedAt });
}

function changedElsewhere() {
  return HttpResponse.json({ error: "changed-elsewhere" }, { status: 409 });
}

function failing() {
  return new HttpResponse(null, { status: 500 });
}

function stubScreen(shown: "desktop" | "phone") {
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: shown === "desktop" && media.includes("min-width"),
    media,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.setPointerCapture = () => {};
});

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  viewerIsIn(TIME_ZONE);
  stubScreen("desktop");
  vi.stubGlobal(
    "ResizeObserver",
    class {
      disconnect() {}
      observe() {}
      unobserve() {}
    },
  );
  vi.stubGlobal("ClipboardEvent", class ClipboardEvent extends Event {});
  vi.stubGlobal("DragEvent", class DragEvent extends Event {});
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  saveRequests.length = 0;
  requestLog.length = 0;
  storedView = draftView();
  draftReads = 0;
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

afterAll(() => {
  server.close();
});

async function renderBuilder(at = programTextsPath(CLIENT_ID)) {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  router = createMemoryRouter(
    [
      {
        Component: ProgramBuilderRoute,
        loader: (args: LoaderFunctionArgs) => {
          draftReads += 1;

          return openBuilder({
            ...args,
            serverLoader: (async () =>
              storedView) as ClientLoaderFunctionArgs["serverLoader"],
          });
        },
        shouldRevalidate,
        path: `/coach/${PROGRAM_BUILDER_ROUTE_SEGMENT}`,
      },
      {
        Component: () => <h1>Client page</h1>,
        path: "/coach/clients/:clientId",
      },
      {
        Component: () => <h1>Program page</h1>,
        path: "/coach/clients/:clientId/program",
      },
      {
        action: frameworkModeAction(publishProgram),
        path: TRAINING_PROGRAMS_API_PATHS.programPublication,
      },
    ],
    { initialEntries: [at] },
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

function textsAt(section: string): string {
  return `${programTextsPath(CLIENT_ID)}#${section}`;
}

function structureAt(section: string): string {
  return `${programBuilderPath(CLIENT_ID)}#${section}`;
}

async function advance(milliseconds: number) {
  await act(() => vi.advanceTimersByTimeAsync(milliseconds));
}

function rail(): HTMLElement {
  return screen.getByRole("complementary", { name: "Program outline" });
}

function railEntry(name: RegExp): HTMLElement {
  return within(rail()).getByRole("button", { name });
}

function modeTab(name: "Structure" | "Texts", scope = rail()): HTMLElement {
  return within(scope).getByRole("tab", { name });
}

function topBar(): HTMLElement {
  const [banner] = screen.getAllByRole("banner", { hidden: true });

  return banner;
}

const SHEET_NAMES = (["en", "ro"] as const).map((language) =>
  documentWordingOf(language).cover.documentLabel("Ana Popescu"),
);

function sheet(): HTMLElement {
  return screen.getByRole("article", {
    name: (name) => SHEET_NAMES.includes(name),
  });
}

function placeTitle(): HTMLElement {
  return screen.getByRole("heading", { level: 1 });
}

function draftLine(): HTMLElement {
  return screen.getByText(/^Ana Popescu · v\d draft/);
}

function headingLevels(): number[] {
  return screen
    .getAllByRole("heading")
    .map((heading) => Number(heading.tagName.slice(1)));
}

function unloadIsHeld(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);

  return event.defaultPrevented;
}

async function openSection(user: User, entry: RegExp, title: string) {
  await user.click(railEntry(entry));
  await screen.findByRole("heading", { level: 1, name: title });
}

async function switchTo(user: User, mode: "Structure" | "Texts") {
  await user.click(modeTab(mode));
  await waitFor(() =>
    expect(modeTab(mode)).toHaveAttribute("aria-selected", "true"),
  );
}

/** jsdom has no native text insertion into an empty line, so the editor takes the typed words from the input event. */
async function typeOnEmptyLine(textbox: HTMLElement, text: string) {
  await act(async () => {
    textbox.dispatchEvent(
      new InputEvent("input", {
        data: text,
        inputType: "insertText",
        bubbles: true,
      }),
    );
  });
}

async function selectAllIn(textbox: HTMLElement) {
  await act(async () => {
    document.getSelection()?.selectAllChildren(textbox);
    document.dispatchEvent(new Event("selectionchange"));
  });
}

async function writeInto(user: User, name: string | RegExp, text: string) {
  const field = screen.getByRole("textbox", { name });
  await user.click(field);
  await typeOnEmptyLine(field, text);
}

async function rewrite(user: User, name: string, text: string) {
  await user.click(screen.getByRole("button", { name: `Edit ${name}` }));
  const field = screen.getByRole("textbox", { name });
  await selectAllIn(field);
  await user.keyboard("{Backspace}");
  if (text !== "") await typeOnEmptyLine(field, text);
  await user.click(
    screen.getByRole("button", { name: `Done editing ${name}` }),
  );
}

/** Sonner closes a notice on the next frame and unmounts it after its exit, which is timed only once that frame's render has run. */
async function letNoticesClose() {
  await advance(300);
  await advance(300);
}

async function resetText(user: User, name: string) {
  await user.click(screen.getByRole("button", { name: `Edit ${name}` }));
  await user.click(screen.getByRole("button", { name: RESET }));
}

async function chooseOption(user: User, field: string, option: string) {
  await user.click(screen.getByRole("combobox", { name: field }));
  await user.click(await screen.findByRole("option", { name: option }));
}

function chooseLevel(user: User, level: string) {
  return chooseOption(user, "Level", level);
}

function chooseLanguage(user: User, language: string) {
  return chooseOption(user, "Language", language);
}

async function resetOwnWarmUp(user: User) {
  await rewrite(user, "Warm-up", OWN_WARM_UP);
  await advance(SAVE_DELAY_MS);
  await resetText(user, "Warm-up");
}

describe("the Texts tab", () => {
  it.each([
    ["Structure", programBuilderPath(CLIENT_ID)],
    ["Texts", programTextsPath(CLIENT_ID)],
  ] as const)(
    "the switch has two tabs and marks the open one, on the %s address",
    async (open, address) => {
      // arrange, act
      await renderBuilder(address);

      // assert
      const list = within(rail()).getByRole("tablist", {
        name: "Editing mode",
      });
      const tabs = within(list).getAllByRole("tab");
      expect(tabs.map((tab) => tab.textContent)).toEqual([
        "Structure",
        "Texts",
      ]);
      const selected = modeTab(open);
      expect(selected).toHaveAttribute("aria-selected", "true");
      expect(
        tabs.filter((tab) => tab.getAttribute("aria-selected") === "true"),
      ).toHaveLength(1);
      const panel = selected.getAttribute("aria-controls") ?? "";
      expect(document.getElementById(panel)).toBeInTheDocument();
    },
  );

  it.each([
    ["Structure", programBuilderPath(CLIENT_ID)],
    ["Texts", programTextsPath(CLIENT_ID)],
  ] as const)(
    "every panel a tab names is on the page, on the %s address",
    async (_open, address) => {
      // arrange, act
      await renderBuilder(address);

      // assert
      const named = Array.from(
        document.querySelectorAll("[aria-controls]"),
        (element) => element.getAttribute("aria-controls") ?? "",
      );
      expect(named.length).toBeGreaterThan(0);
      for (const id of named)
        expect(document.getElementById(id)).toBeInTheDocument();
    },
  );

  it("the switch moves with the arrow keys and opens the focused tab with Enter or Space", async () => {
    // arrange
    const user = await renderBuilder(programBuilderPath(CLIENT_ID));
    modeTab("Structure").focus();

    // act
    await user.keyboard("{ArrowRight}");

    // assert
    expect(modeTab("Texts")).toHaveFocus();

    // act
    await user.keyboard("{Enter}");

    // assert
    await waitFor(() =>
      expect(modeTab("Texts")).toHaveAttribute("aria-selected", "true"),
    );
    expect(router.state.location.pathname).toBe(programTextsPath(CLIENT_ID));

    // act
    modeTab("Texts").focus();
    await user.keyboard("{ArrowLeft}");
    await user.keyboard(" ");

    // assert
    await waitFor(() =>
      expect(modeTab("Structure")).toHaveAttribute("aria-selected", "true"),
    );
    expect(router.state.location.pathname).toBe(programBuilderPath(CLIENT_ID));
  });

  it("Tab from the selected switch item goes straight to Overview", async () => {
    // arrange
    const user = await renderBuilder();
    modeTab("Texts").focus();

    // act
    await user.tab();

    // assert
    expect(railEntry(/^Overview/)).toHaveFocus();
  });

  it("the sections drawer has its own switch, marking the open tab", async () => {
    // arrange
    stubScreen("phone");
    const user = await renderBuilder();

    // act
    await user.click(screen.getByRole("button", { name: "Program sections" }));

    // assert
    const drawer = await screen.findByRole("dialog", {
      name: "Program outline",
    });
    expect(
      within(drawer).getByRole("tablist", { name: "Editing mode" }),
    ).toBeInTheDocument();
    expect(modeTab("Texts", drawer)).toHaveAttribute("aria-selected", "true");
    expect(modeTab("Structure", drawer)).toHaveAttribute(
      "aria-selected",
      "false",
    );
    const panel = modeTab("Texts", drawer).getAttribute("aria-controls") ?? "";
    expect(document.getElementById(panel)).toBeInTheDocument();
  });

  it("switching keeps the place and reads the draft no more", async () => {
    // arrange
    const user = await renderBuilder(programBuilderPath(CLIENT_ID));
    await openSection(user, /^2\s?Hypertrophy/, "Block 2 · Hypertrophy");
    const hash = router.state.location.hash;

    // act
    await switchTo(user, "Texts");

    // assert
    expect(router.state.location.hash).toBe(hash);
    expect(placeTitle()).toHaveTextContent("Block 2 · Hypertrophy");

    // act
    await switchTo(user, "Structure");

    // assert
    expect(router.state.location.hash).toBe(`#block-${HYPERTROPHY_ID}`);
    expect(placeTitle()).toHaveTextContent("Block 2 · Hypertrophy");
    expect(draftReads).toBe(1);
  });

  it("opening on a Texts address with a block keeps both", async () => {
    // arrange, act
    await renderBuilder(textsAt(`block-${HYPERTROPHY_ID}`));

    // assert
    expect(modeTab("Texts")).toHaveAttribute("aria-selected", "true");
    await waitFor(() =>
      expect(placeTitle()).toHaveTextContent("Block 2 · Hypertrophy"),
    );
    expect(
      within(sheet()).getByRole("region", { name: "Hypertrophy" }),
    ).toBeInTheDocument();
    expect(within(sheet()).getByText(HYPERTROPHY_TITLE)).toBeInTheDocument();
  });

  it("Texts has no Add block, no problem marks and no library, and keeps the top bar's draft controls", async () => {
    // arrange
    storedView = draftView({ content: supersetInFullBodyB(filledPlan()) });
    const user = await renderBuilder(programBuilderPath(CLIENT_ID));
    await openSection(user, /^2\s?Hypertrophy/, "Block 2 · Hypertrophy");
    expect(
      within(rail()).getByRole("button", { name: "Add block" }),
    ).toBeInTheDocument();

    // act
    await switchTo(user, "Texts");

    // assert
    expect(
      within(rail()).queryByRole("button", { name: "Add block" }),
    ).not.toBeInTheDocument();
    expect(within(rail()).queryByText(/has a problem/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Exercise library" }),
    ).not.toBeInTheDocument();
    const banner = topBar();
    expect(draftLine()).toHaveTextContent("Ana Popescu · v1 draft");
    expect(
      within(banner).getByRole("button", { name: / worth a look$/ }),
    ).toBeInTheDocument();
    expect(
      within(banner).getByRole("button", { name: "Publish" }),
    ).toBeInTheDocument();
    expect(
      within(banner).getByRole("button", { name: "Draft actions" }),
    ).toBeInTheDocument();
  });

  it("a library left open in Structure is gone in Texts", async () => {
    // arrange
    const user = await renderBuilder(programBuilderPath(CLIENT_ID));
    await openSection(user, /^2\s?Hypertrophy/, "Block 2 · Hypertrophy");
    expect(
      screen.getByRole("complementary", { name: "Exercise library" }),
    ).toBeInTheDocument();

    // act
    await switchTo(user, "Texts");

    // assert
    expect(
      screen.queryByRole("complementary", { name: "Exercise library" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Exercise library" }),
    ).not.toBeInTheDocument();
  });

  it("Continue to texts shows under the last block only and opens Texts on Overview", async () => {
    // arrange
    const user = await renderBuilder(programBuilderPath(CLIENT_ID));
    expect(
      screen.queryByRole("link", { name: "Continue to texts" }),
    ).not.toBeInTheDocument();
    await openSection(user, /^2\s?Hypertrophy/, "Block 2 · Hypertrophy");
    expect(
      screen.queryByRole("link", { name: "Continue to texts" }),
    ).not.toBeInTheDocument();
    await openSection(user, /^3\s?Deload/, "Block 3 · Deload");

    // act
    await user.click(screen.getByRole("link", { name: "Continue to texts" }));

    // assert
    await waitFor(() =>
      expect(modeTab("Texts")).toHaveAttribute("aria-selected", "true"),
    );
    expect(placeTitle()).toHaveTextContent("Overview");
    expect(router.state.location.hash).toBe("#plan");
  });

  it("Continue to texts shows under an ended last block too", async () => {
    // arrange
    storedView = laterDraft(TENTH_MARCH);

    // act
    const user = await renderBuilder(programBuilderPath(CLIENT_ID));
    await openSection(user, /^3\s?Deload/, "Block 3 · Deload");

    // assert
    expect(
      screen.getByRole("link", { name: "Continue to texts" }),
    ).toBeInTheDocument();
  });

  it("the tab title names Texts and the place", async () => {
    // arrange, act
    await renderBuilder();

    // assert
    await waitFor(() =>
      expect(document.title).toBe("Texts · Overview · Ana Popescu | Evoa"),
    );
  });
});

describe("what the Texts tab shows", () => {
  it("Overview holds the cover with draft, the glance, the reading guide and the closing fields", async () => {
    // arrange, act
    await renderBuilder(textsAt("plan"));

    // assert
    const document = within(sheet());
    expect(document.getByText(/^From Coach/).parentElement).toHaveTextContent(
      /· Version 1 · draft$/,
    );
    expect(
      document.getByRole("region", { name: "Your program at a glance" }),
    ).toBeInTheDocument();
    expect(
      document.getByRole("region", { name: "How to read your sessions" }),
    ).toBeInTheDocument();
    expect(
      document.getByRole("textbox", { name: "Nutrition (optional)" }),
    ).toBeInTheDocument();
    expect(
      document.getByRole("textbox", { name: "Lifestyle (optional)" }),
    ).toBeInTheDocument();
  });

  it.each([
    ["Overview", "plan", /Your program at a glance/],
    ["a block", `block-${FOUNDATION_ID}`, /Building your base/],
  ])(
    "%s of a draft's document prints no form-day marker, note or key",
    async (_, place, shown) => {
      // arrange, act
      await renderBuilder(textsAt(place));

      // assert
      await waitFor(() => expect(sheet()).toHaveTextContent(shown));
      expect(sheet()).not.toHaveTextContent(/check-in form day/i);
      expect(sheet()).not.toHaveTextContent(/every two weeks/i);
      expect(sheet().querySelector(".bg-check-in-marker")).toBeNull();
    },
  );

  it("a block holds its opener, its first week and the line naming the later weeks", async () => {
    // arrange, act
    await renderBuilder(textsAt(`block-${FOUNDATION_ID}`));

    // assert
    const document = within(sheet());
    await waitFor(() =>
      expect(document.getByText(FOUNDATION_TITLE)).toBeInTheDocument(),
    );
    expect(
      document.getByRole("heading", { name: /^16–22\sDecember$/ }),
    ).toBeInTheDocument();
    expect(document.getByText(/^Weeks 2–4 print the same/)).toBeInTheDocument();
  });

  it.each([
    ["Overview", "plan"],
    ["a block", `block-${FOUNDATION_ID}`],
  ])(
    "%s has one h1, the place, and no heading skips a level",
    async (_, section) => {
      // arrange, act
      await renderBuilder(textsAt(section));
      await waitFor(() => expect(sheet()).toBeInTheDocument());

      // assert
      const levels = headingLevels();
      expect(levels.filter((level) => level === 1)).toHaveLength(1);
      expect(levels[0]).toBe(1);
      levels.forEach((level, index) => {
        if (index > 0) expect(level - levels[index - 1]).toBeLessThanOrEqual(1);
      });
    },
  );
});

describe("what is left to write", () => {
  it("a new program has every text ready", async () => {
    // arrange, act
    await renderBuilder();

    // assert
    for (const entry of [
      /^Overview/,
      /^1\s?Foundation/,
      /^2\s?Hypertrophy/,
      /^3\s?Deload/,
    ]) {
      expect(railEntry(entry)).toHaveTextContent("All texts ready");
    }
  });

  it("clearing a block's split text leaves one to write there, and writing it again readies it", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt(`block-${HYPERTROPHY_ID}`));
    await waitFor(() =>
      expect(placeTitle()).toHaveTextContent("Block 2 · Hypertrophy"),
    );

    // act
    await rewrite(user, "Split text", "");

    // assert
    expect(railEntry(/^2\s?Hypertrophy/)).toHaveTextContent("1 to write");
    expect(railEntry(/^1\s?Foundation/)).toHaveTextContent("All texts ready");

    // act
    await writeInto(user, "Split text", "Three full-body days.");

    // assert
    await waitFor(() =>
      expect(railEntry(/^2\s?Hypertrophy/)).toHaveTextContent(
        "All texts ready",
      ),
    );
  });

  it("a version 2 draft has one to write on Overview until the change note is written", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = laterDraft(SIXTEENTH_DECEMBER);
    const user = await renderBuilder(textsAt("plan"));
    expect(railEntry(/^Overview/)).toHaveTextContent("1 to write");

    // act
    await writeInto(user, "What changed and why", "Fewer sets.");

    // assert
    await waitFor(() =>
      expect(railEntry(/^Overview/)).toHaveTextContent("All texts ready"),
    );
  });

  it("clearing Daily steps leaves one to write on every block that has not ended, and an ended block keeps its ended line", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    storedView = laterDraft(FOURTH_JANUARY);
    const user = await renderBuilder(textsAt(`block-${HYPERTROPHY_ID}`));
    await waitFor(() =>
      expect(placeTitle()).toHaveTextContent("Block 2 · Hypertrophy"),
    );

    // act
    await rewrite(user, "Daily steps", "");

    // assert
    expect(railEntry(/^2\s?Hypertrophy/)).toHaveTextContent("1 to write");
    expect(railEntry(/^3\s?Deload/)).toHaveTextContent("1 to write");
    const foundation = railEntry(/^1\s?Foundation/);
    expect(foundation).toHaveTextContent("ended 31 December");
    expect(foundation).not.toHaveTextContent(/to write|All texts ready/);
  });
});

describe("saving what she writes", () => {
  it("a text she writes is saved by the draft's save", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt("plan"));

    // act
    await writeInto(user, `${FOCUS} (optional)`, "Learn the squat.");

    // assert
    expect(draftLine()).toHaveTextContent("· Saving…");

    // act
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(draftLine()).toHaveTextContent("· Saved"));
    expect(saveRequests).toHaveLength(1);
    expect(saveRequests[0].content.header.focus).toBe("Learn the squat.");
    expect(requestLog).toEqual(["save"]);
  });

  it("a text survives the switch with its save pending", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt("plan"));
    await writeInto(user, `${FOCUS} (optional)`, "Learn the squat.");

    // act
    await switchTo(user, "Structure");
    await switchTo(user, "Texts");

    // assert
    expect(within(sheet()).getByText("Learn the squat.")).toBeInTheDocument();

    // act
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    expect(saveRequests[0].content.header.focus).toBe("Learn the squat.");
    expect(draftReads).toBe(1);
  });

  it("a failed save keeps her text, says so with its retry, and leaving warns first", async () => {
    // arrange
    answerSaves(failing);
    const user = await renderBuilder(textsAt("plan"));
    await writeInto(user, `${FOCUS} (optional)`, "Learn the squat.");

    // act
    await advance(SAVE_DELAY_MS);

    // assert
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /stopping your latest changes from saving/,
    );
    expect(
      screen.getByRole("button", { name: "Try again now" }),
    ).toBeInTheDocument();
    expect(within(sheet()).getByText("Learn the squat.")).toBeInTheDocument();
    expect(unloadIsHeld()).toBe(true);
  });

  it("a draft changed elsewhere closes the field and locks editing", async () => {
    // arrange
    answerSaves(changedElsewhere);
    const user = await renderBuilder(textsAt("plan"));
    await writeInto(user, `${FOCUS} (optional)`, "Learn the squat.");

    // act
    await advance(SAVE_DELAY_MS);

    // assert
    expect(
      await screen.findByRole("alertdialog", {
        name: "This draft changed elsewhere",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: `Done editing ${FOCUS}`,
        hidden: true,
      }),
    ).not.toBeInTheDocument();

    // act
    await typeOnEmptyLine(
      screen.getByRole("textbox", {
        name: "Nutrition (optional)",
        hidden: true,
      }),
      "Eat well.",
    );
    await advance(SAVE_DELAY_MS);

    // assert
    expect(saveRequests).toHaveLength(1);
  });

  it("Reload after changed elsewhere loads the stored draft", async () => {
    // arrange
    answerSaves(changedElsewhere);
    const user = await renderBuilder(textsAt("plan"));
    await writeInto(user, `${FOCUS} (optional)`, "Learn the squat.");
    await advance(SAVE_DELAY_MS);
    const dialog = await screen.findByRole("alertdialog", {
      name: "This draft changed elsewhere",
    });
    const stored = beginnerPlan();
    storedView = draftView({
      content: {
        ...stored,
        header: { ...stored.header, focus: "Stored focus." },
      },
      updatedAt: SAVED_ELSEWHERE_AT,
    });

    // act
    await user.click(within(dialog).getByRole("button", { name: "Reload" }));

    // assert
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(draftReads).toBe(2);
    expect(within(sheet()).getByText("Stored focus.")).toBeInTheDocument();
    expect(
      within(sheet()).getByRole("button", { name: `Edit ${FOCUS}` }),
    ).toBeInTheDocument();
  });

  it("opening Publish closes the field and keeps the text, and the publication waits for the save", async () => {
    // arrange
    storedView = draftView({ content: filledPlan() });
    answerSaves(savedAt(FIRST_SAVE_AT));
    answerPublish(() =>
      HttpResponse.json({
        status: "published",
        redirectTo: programPagePath(CLIENT_ID),
      }),
    );
    const user = await renderBuilder(textsAt("plan"));
    await writeInto(user, `${FOCUS} (optional)`, "Learn the squat.");

    // act
    await user.click(
      within(topBar()).getByRole("button", {
        name: "Publish",
      }),
    );

    // assert
    const dialog = await screen.findByRole("dialog", {
      name: "Publish version 1",
    });
    expect(
      screen.queryByRole("button", {
        name: `Done editing ${FOCUS}`,
        hidden: true,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("article", { hidden: true })).getByText(
        "Learn the squat.",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Saving…" }),
    ).toBeDisabled();

    // act
    await advance(SAVE_DELAY_MS);
    const publish = await within(dialog).findByRole("button", {
      name: "Publish anyway",
    });
    await waitFor(() => expect(publish).toBeEnabled());
    await user.click(publish);

    // assert
    expect(
      await screen.findByRole("heading", { name: "Program page" }),
    ).toBeInTheDocument();
    expect(requestLog).toEqual(["save", "publish"]);
    expect(saveRequests[0].content.header.focus).toBe("Learn the squat.");
  });
});

describe("the review from Texts", () => {
  it("a finding opened from Texts opens in Structure, on its block with its session open", async () => {
    // arrange
    storedView = draftView({
      content: supersetInFullBodyB(filledPlan()),
      libraryExercises: [BARBELL_SQUAT],
    });
    const user = await renderBuilder(textsAt("plan"));
    await user.click(
      within(topBar()).getByRole("button", {
        name: / worth a look$/,
      }),
    );
    const review = await screen.findByRole("dialog", {
      name: "Review the draft",
    });

    // act
    await user.click(
      within(review).getByRole("button", { name: FULL_BODY_B_SUPERSET }),
    );

    // assert
    await waitFor(() =>
      expect(modeTab("Structure")).toHaveAttribute("aria-selected", "true"),
    );
    expect(router.state.location.pathname).toBe(programBuilderPath(CLIENT_ID));
    expect(router.state.location.hash).toBe(`#block-${HYPERTROPHY_ID}`);
    expect(placeTitle()).toHaveTextContent("Block 2 · Hypertrophy");
    expect(
      within(screen.getByRole("article", { name: "Full Body B" })).getByRole(
        "textbox",
        { name: "Session name" },
      ),
    ).toBeInTheDocument();
  });
});

describe("ended blocks in Texts", () => {
  it("an ended block reads as printed under its ended line, and the block she is in can be written", async () => {
    // arrange
    storedView = laterDraft(FOURTH_JANUARY);

    // act
    const user = await renderBuilder(textsAt(`block-${FOUNDATION_ID}`));

    // assert
    await waitFor(() =>
      expect(placeTitle()).toHaveTextContent("Block 1 · Foundation"),
    );
    expect(
      screen.getByText(
        "This block ended 31 December. Ana has trained it, so it can’t be changed.",
      ),
    ).toBeInTheDocument();
    expect(within(sheet()).getByText(FOUNDATION_TITLE)).toBeInTheDocument();
    expect(
      within(sheet()).queryAllByRole("button", { name: /^Edit / }),
    ).toHaveLength(0);
    expect(within(sheet()).queryAllByRole("textbox")).toHaveLength(0);

    // act
    await openSection(user, /^2\s?Hypertrophy/, "Block 2 · Hypertrophy");

    // assert
    expect(
      within(sheet()).getByRole("button", { name: "Edit Block intro" }),
    ).toBeInTheDocument();
    expect(
      within(sheet()).getByRole("textbox", {
        name: "A note from Eli (optional)",
      }),
    ).toBeInTheDocument();
  });
});

describe("Structure and Texts together", () => {
  it("a split chosen in Structure prints its standard text in Texts", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(structureAt(`block-${FOUNDATION_ID}`));
    await waitFor(() =>
      expect(placeTitle()).toHaveTextContent("Block 1 · Foundation"),
    );
    await user.click(screen.getByRole("combobox", { name: "Split" }));
    await user.click(
      await screen.findByRole("option", { name: "Upper / Lower" }),
    );
    const confirm = screen.queryByRole("button", { name: "Rebuild sessions" });
    if (confirm) await user.click(confirm);

    // act
    await switchTo(user, "Texts");

    // assert
    const [, description] = SplitTemplate.of("upper-lower")
      .text(4, "en")
      .split("\n");
    expect(description).toBeTruthy();
    expect(sheet()).toHaveTextContent(description);
  });

  it("the calibration text follows the block's calibration week and keeps what she wrote", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(structureAt(`block-${FOUNDATION_ID}`));
    await waitFor(() =>
      expect(placeTitle()).toHaveTextContent("Block 1 · Foundation"),
    );
    const calibration = () =>
      screen.getByRole("switch", { name: "Calibration week" });
    await user.click(calibration());
    await switchTo(user, "Texts");
    await rewrite(user, "Calibration week", "Find your weights.");

    // act
    await switchTo(user, "Structure");
    await user.click(calibration());
    await switchTo(user, "Texts");

    // assert
    expect(
      within(sheet()).queryByRole("button", { name: "Edit Calibration week" }),
    ).not.toBeInTheDocument();

    // act
    await switchTo(user, "Structure");
    await user.click(calibration());
    await switchTo(user, "Texts");

    // assert
    expect(
      within(sheet()).getByRole("button", { name: "Edit Calibration week" }),
    ).toBeInTheDocument();
    expect(within(sheet()).getByText("Find your weights.")).toBeInTheDocument();
  });
});

describe("a Texts address naming a block the draft does not have", () => {
  it("opens Overview for a version 1 draft", async () => {
    // arrange, act
    await renderBuilder(textsAt("block-gone"));

    // assert
    await waitFor(() => expect(placeTitle()).toHaveTextContent("Overview"));
    expect(modeTab("Texts")).toHaveAttribute("aria-selected", "true");
  });

  it("opens the block she is in for a version 2 draft", async () => {
    // arrange
    storedView = laterDraft(SIXTEENTH_DECEMBER);

    // act
    await renderBuilder(textsAt("block-gone"));

    // assert
    await waitFor(() =>
      expect(placeTitle()).toHaveTextContent("Block 1 · Foundation"),
    );
  });
});

describe("a draft stored without guide texts", () => {
  it("shows each guide text as the standard, and editing one sends that key only", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt("plan"));
    for (const guide of [
      "How to read your session",
      "No weight listed",
      "Warm-up",
      "How to progress",
      "Low-energy session",
    ]) {
      expect(
        within(sheet()).getByRole("button", { name: `Edit ${guide}` }),
      ).toBeInTheDocument();
    }

    // act
    await rewrite(user, "How to progress", "Add weight each week.");
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    expect(saveRequests[0].guideTexts).toEqual({
      progression: "Add weight each week.",
    });
  });
});

describe("resetting a text to its standard", () => {
  it("a new program marks no text as changed, on Overview and in a block", async () => {
    // arrange
    const user = await renderBuilder(textsAt("plan"));

    // assert
    for (const edit of within(sheet()).getAllByRole("button", {
      name: /^Edit /,
    })) {
      expect(edit).toHaveAccessibleDescription("");
    }
    expect(within(sheet()).queryByText(CHANGED)).not.toBeInTheDocument();

    // act
    await openSection(user, /^1\s?Foundation/, "Block 1 · Foundation");

    // assert
    for (const edit of within(sheet()).getAllByRole("button", {
      name: /^Edit /,
    })) {
      expect(edit).toHaveAccessibleDescription("");
    }
    expect(within(sheet()).queryByText(CHANGED)).not.toBeInTheDocument();
  });

  it("a reset is saved by the draft's save, says so and offers Undo", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt("plan"));
    await rewrite(user, "Warm-up", OWN_WARM_UP);
    await advance(SAVE_DELAY_MS);

    // assert
    expect(saveRequests[0].guideTexts).toEqual({ warmUp: OWN_WARM_UP });

    // act
    await resetText(user, "Warm-up");

    // assert
    expect(draftLine()).toHaveTextContent("· Saving…");
    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();

    // act
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(draftLine()).toHaveTextContent("· Saved"));
    expect(saveRequests[1].guideTexts).toEqual({ warmUp: WARM_UP_STANDARD });
    expect(requestLog).toEqual(["save", "save"]);
  });

  it("Undo puts her wording back, marks it again, returns focus to its edit action and is saved", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt("plan"));
    await resetOwnWarmUp(user);

    // act
    await user.click(await screen.findByRole("button", { name: "Undo" }));

    // assert
    expect(within(sheet()).getByText(OWN_WARM_UP)).toBeInTheDocument();
    const edit = within(sheet()).getByRole("button", { name: "Edit Warm-up" });
    expect(edit).toHaveFocus();
    expect(edit).toHaveAccessibleDescription(expect.stringContaining(CHANGED));

    // act
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() =>
      expect(saveRequests.at(-1)?.guideTexts).toEqual({ warmUp: OWN_WARM_UP }),
    );
  });

  it("Undo restores the wording she had before the reset, even after she typed in the reset text", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt("plan"));
    await resetOwnWarmUp(user);
    const field = screen.getByRole("textbox", { name: "Warm-up" });
    await selectAllIn(field);
    await user.keyboard("{Backspace}");
    await typeOnEmptyLine(field, "Something else.");

    // act
    await user.click(await screen.findByRole("button", { name: "Undo" }));

    // assert
    expect(within(sheet()).getByText(OWN_WARM_UP)).toBeInTheDocument();
    expect(
      within(sheet()).queryByText("Something else."),
    ).not.toBeInTheDocument();
  });

  it("two resets each keep their own Undo", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt("plan"));
    await rewrite(user, "Warm-up", OWN_WARM_UP);
    await rewrite(user, "How to progress", "Add a rep each week.");
    await resetText(user, "Warm-up");
    await resetText(user, "How to progress");

    // assert
    expect(await screen.findAllByRole("button", { name: "Undo" })).toHaveLength(
      2,
    );

    // act
    const [firstUndo, secondUndo] = screen.getAllByRole("button", {
      name: "Undo",
    });
    await user.click(firstUndo);
    await user.click(secondUndo);

    // assert
    expect(within(sheet()).getByText(OWN_WARM_UP)).toBeInTheDocument();
    expect(
      within(sheet()).getByText("Add a rep each week."),
    ).toBeInTheDocument();
  });

  it("Undo still restores the text after she moves to Structure", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt("plan"));
    await resetOwnWarmUp(user);
    await switchTo(user, "Structure");

    // act
    await user.click(await screen.findByRole("button", { name: "Undo" }));
    await switchTo(user, "Texts");

    // assert
    expect(within(sheet()).getByText(OWN_WARM_UP)).toBeInTheDocument();
  });

  it("Undo is reached by keyboard", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt("plan"));
    await resetOwnWarmUp(user);
    const undo = await screen.findByRole("button", { name: "Undo" });

    // act
    await user.keyboard("{Alt>}[KeyT]{/Alt}");
    for (let press = 0; press < 3 && document.activeElement !== undo; press++) {
      await user.tab();
    }

    // assert
    expect(undo).toHaveFocus();

    // act
    await user.keyboard("{Enter}");

    // assert
    expect(
      within(sheet()).getByRole("button", { name: "Edit Warm-up" }),
    ).toHaveFocus();
    expect(within(sheet()).getByText(OWN_WARM_UP)).toBeInTheDocument();
  });

  it("a reset that cannot be saved keeps the standard on screen, says not saved and is retried", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt("plan"));
    await rewrite(user, "Warm-up", OWN_WARM_UP);
    await advance(SAVE_DELAY_MS);
    answerSaves(failing);

    // act
    await resetText(user, "Warm-up");
    await advance(SAVE_DELAY_MS);

    // assert
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /stopping your latest changes from saving/,
    );
    expect(
      screen.getByRole("button", { name: "Try again now" }),
    ).toBeInTheDocument();
    expect(
      within(sheet()).getByText(WARM_UP_STANDARD.split("\n")[1]),
    ).toBeInTheDocument();
    expect(unloadIsHeld()).toBe(true);
  });

  it("the notice closes when the draft has changed elsewhere", async () => {
    // arrange
    answerSaves(changedElsewhere);
    const user = await renderBuilder(textsAt("plan"));
    await rewrite(user, "Warm-up", OWN_WARM_UP);
    await resetText(user, "Warm-up");

    // act
    await advance(SAVE_DELAY_MS);

    // assert
    expect(
      await screen.findByRole("alertdialog", {
        name: "This draft changed elsewhere",
      }),
    ).toBeInTheDocument();

    // act
    await letNoticesClose();

    // assert
    expect(
      screen.queryByRole("button", { name: "Undo", hidden: true }),
    ).not.toBeInTheDocument();
  });

  it("the notice closes when she leaves the builder", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt("plan"));
    await resetOwnWarmUp(user);
    await advance(SAVE_DELAY_MS);
    expect(
      await screen.findByRole("button", { name: "Undo" }),
    ).toBeInTheDocument();

    // act
    await act(() => router.navigate(`/coach/clients/${CLIENT_ID}`));
    await screen.findByRole("heading", { name: "Client page" });
    await letNoticesClose();

    // assert
    expect(
      screen.queryByRole("button", { name: "Undo" }),
    ).not.toBeInTheDocument();
  });

  it("a guide text reset in one block is reset in every block", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt(`block-${FOUNDATION_ID}`));
    await rewrite(user, "Daily steps", "Walk more.");

    // act
    await resetText(user, "Daily steps");
    await openSection(user, /^2\s?Hypertrophy/, "Block 2 · Hypertrophy");

    // assert
    expect(
      within(sheet()).getByRole("button", { name: "Edit Daily steps" }),
    ).not.toHaveAccessibleDescription(CHANGED);
    expect(within(sheet()).queryByText(CHANGED)).not.toBeInTheDocument();
    expect(within(sheet()).queryByText("Walk more.")).not.toBeInTheDocument();
  });

  it("the intro of a block whose type changed reads as changed, and a reset gives the new type's intro", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const content = beginnerPlan();
    const [first, second, ...others] = content.plan.blocks;
    storedView = draftView({
      content: {
        ...content,
        plan: { blocks: [first, { ...second, type: "strength" }, ...others] },
      },
    });
    const user = await renderBuilder(textsAt(`block-${HYPERTROPHY_ID}`));

    // assert
    expect(
      within(sheet()).getByRole("button", { name: "Edit Block intro" }),
    ).toHaveAccessibleDescription(CHANGED);

    // act
    await resetText(user, "Block intro");

    // assert
    expect(
      within(sheet()).getByRole("textbox", { name: "Block intro" }),
    ).toHaveTextContent(
      templateText("block.strength", "en").split("\n")[0].replaceAll("*", ""),
    );

    // act
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    expect(saveRequests[0].content.plan.blocks[1].introText).toBe(
      templateText("block.strength", "en"),
    );
  });

  it("an emptied split text resets from its empty field and stops counting as a text to write", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt(`block-${HYPERTROPHY_ID}`));
    await rewrite(user, "Split text", "");

    // assert
    expect(railEntry(/^2\s?Hypertrophy/)).toHaveTextContent("1 to write");

    // act
    await user.click(screen.getByRole("textbox", { name: /^Split text/ }));
    await user.click(screen.getByRole("button", { name: RESET }));

    // assert
    await waitFor(() =>
      expect(railEntry(/^2\s?Hypertrophy/)).toHaveTextContent(
        "All texts ready",
      ),
    );
    expect(sheet()).toHaveTextContent(/Full Body, 3x/);
  });

  it("an ended block shows no mark and no reset for a text that differs from its standard", async () => {
    // arrange
    storedView = laterDraft(FOURTH_JANUARY, {
      guideTexts: { steps: "Walk more." },
    });

    // act
    await renderBuilder(textsAt(`block-${FOUNDATION_ID}`));

    // assert
    expect(within(sheet()).getByText("Walk more.")).toBeInTheDocument();
    expect(within(sheet()).queryByText(CHANGED)).not.toBeInTheDocument();
    expect(
      within(sheet()).queryByRole("button", { name: RESET }),
    ).not.toBeInTheDocument();
  });
});

describe("changing the program's language", () => {
  const ROMANIAN_WARM_UP_TITLE = parseTemplate(
    templateText("warmUp", "ro"),
  ).title;

  beforeEach(() => {
    storedView = draftView({ guideTexts: standardGuideTexts("en") });
  });

  it("turns every untouched text to the new language and saves the language with the texts in one save", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(structureAt("plan"));

    // act
    await chooseLanguage(user, "Romanian");
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    const [save] = saveRequests;
    expect(save.language).toBe("ro");
    expect(save.guideTexts).toEqual(standardGuideTexts("ro"));
    for (const block of save.content.plan.blocks) {
      expect(block.introText).toBe(templateText(`block.${block.type}`, "ro"));
    }

    // act
    await switchTo(user, "Texts");

    // assert
    expect(
      within(sheet()).getByText(ROMANIAN_WARM_UP_TITLE),
    ).toBeInTheDocument();
    expect(screen.queryByText(CHANGED)).not.toBeInTheDocument();
  });

  it("keeps a text she rewrote, marked as changed, and resets it to the new language", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt("plan"));
    await rewrite(user, "Warm-up", OWN_WARM_UP);
    await switchTo(user, "Structure");

    // act
    await chooseLanguage(user, "Romanian");
    await switchTo(user, "Texts");

    // assert
    expect(within(sheet()).getByText(OWN_WARM_UP)).toBeInTheDocument();
    expect(
      within(sheet()).getByRole("button", { name: "Edit Warm-up" }),
    ).toHaveAccessibleDescription(CHANGED);

    // act
    await resetText(user, "Warm-up");
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() =>
      expect(saveRequests.at(-1)?.guideTexts.warmUp).toBe(
        templateText("warmUp", "ro"),
      ),
    );
  });

  it("turns the texts back when she chooses the first language again", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(structureAt("plan"));

    // act
    await chooseLanguage(user, "Romanian");
    await chooseLanguage(user, "English");
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests.length).toBeGreaterThan(0));
    const last = saveRequests.at(-1);
    expect(last?.language).toBe("en");
    expect(last?.guideTexts).toEqual(standardGuideTexts("en"));
  });

  it("changes no text when only the level changes", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(structureAt("plan"));

    // act
    await chooseLevel(user, "Intermediate");
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    const [save] = saveRequests;
    expect(save.guideTexts).toEqual(standardGuideTexts("en"));
    expect(save.content.plan.blocks[0].introText).toBe(
      beginnerPlan().plan.blocks[0].introText,
    );
  });

  it("a switch that could not be saved is retried whole", async () => {
    // arrange
    answerSaves(failing);
    const user = await renderBuilder(structureAt("plan"));
    await chooseLanguage(user, "Romanian");
    await advance(SAVE_DELAY_MS);
    await screen.findByRole("alert");
    answerSaves(savedAt(FIRST_SAVE_AT));

    // act
    await advance(RETRY_INTERVAL_MS);

    // assert
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
    );
    expect(saveRequests.at(-1)).toMatchObject({
      language: "ro",
      guideTexts: standardGuideTexts("ro"),
    });
  });

  it("leaves a draft that stores no guide texts without any", async () => {
    // arrange
    storedView = draftView();
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(structureAt("plan"));

    // act
    await chooseLanguage(user, "Romanian");
    await advance(SAVE_DELAY_MS);

    // assert
    await waitFor(() => expect(saveRequests).toHaveLength(1));
    expect(saveRequests[0].guideTexts).toEqual({});

    // act
    await switchTo(user, "Texts");

    // assert
    expect(
      within(sheet()).getByText(ROMANIAN_WARM_UP_TITLE),
    ).toBeInTheDocument();
  });
});

describe("a Romanian draft", () => {
  it("shows the program-wide part in Romanian with its editing controls in English", async () => {
    // arrange
    storedView = draftView({
      language: "ro",
      guideTexts: { warmUp: OWN_WARM_UP },
    });
    const wording = documentWordingOf("ro");

    // act
    const user = await renderBuilder(textsAt("plan"));

    // assert
    expect(screen.getByRole("article")).toHaveAttribute("lang", "ro");
    expect(
      screen.getByRole("heading", { name: wording.glance.heading }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: wording.readingGuide.heading }),
    ).toBeInTheDocument();
    const edits = screen.getAllByRole("button", { name: /^Edit / });
    expect(edits.length).toBeGreaterThan(0);
    for (const edit of edits)
      expect(edit.closest("[lang]")).toHaveAttribute("lang", "en");
    expect(screen.getByText("Program title")).toHaveAttribute("lang", "en");
    const optionalMarks = screen.getAllByText("(optional)");
    expect(optionalMarks.length).toBeGreaterThan(0);
    for (const mark of optionalMarks)
      expect(mark.closest("[lang]")).toHaveAttribute("lang", "en");
    expect(screen.getByText(CHANGED).closest("[lang]")).toHaveAttribute(
      "lang",
      "en",
    );
    expect(
      screen.getByRole("textbox", { name: /^Program title/ }),
    ).toHaveAttribute("aria-placeholder", documentTitleOf("", "Ana", "ro"));
    expect(
      screen.getByRole("textbox", { name: `${FOCUS} (optional)` }),
    ).toHaveAttribute(
      "aria-placeholder",
      "What she concentrates on until her next check-in form",
    );
    expect(screen.getByText(`${FOCUS}`).closest("[lang]")).toHaveAttribute(
      "lang",
      "en",
    );

    // act
    await user.click(screen.getByRole("button", { name: "Edit Warm-up" }));

    // assert
    expect(
      screen.getByRole("button", { name: RESET }).closest("[lang]"),
    ).toHaveAttribute("lang", "en");
    expect(
      screen
        .getByRole("button", { name: "Done editing Warm-up" })
        .closest("[lang]"),
    ).toHaveAttribute("lang", "en");
  });

  it("names the block and its repeated weeks in Romanian in a block's part", async () => {
    // arrange
    const plan = beginnerPlan();
    const [foundation, ...later] = plan.plan.blocks;
    storedView = draftView({
      language: "ro",
      content: {
        ...plan,
        plan: { blocks: [{ ...foundation, introText: "" }, ...later] },
      },
    });
    const { weeks } = documentWordingOf("ro");

    // act
    await renderBuilder(textsAt(`block-${FOUNDATION_ID}`));

    // assert
    expect(
      await screen.findByText(weeks.repeatPages([2, 3, 4])),
    ).toBeInTheDocument();
    expect(screen.queryByText(/prints? the same/)).toBeNull();
    expect(screen.getByText("Foundation block")).toHaveAttribute("lang", "en");
  });

  it.each([["plan"], [`block-${FOUNDATION_ID}`]])(
    "keeps the Structure tab in English, on %s",
    async (section) => {
      // arrange
      const structureText = async (language: "en" | "ro") => {
        storedView = draftView({ language });
        await renderBuilder(structureAt(section));
        const text = screen.getByRole("main").textContent ?? "";
        const control = screen.queryByRole("combobox", { name: "Language" });
        const ownValue = control?.textContent ?? "";
        cleanup();

        return text.replace(ownValue, "");
      };

      // act
      const englishText = await structureText("en");
      const romanianText = await structureText("ro");

      // assert
      expect(romanianText).toBe(englishText);
    },
  );

  it("follows a change of the draft's language and keeps what she wrote", async () => {
    // arrange
    answerSaves(savedAt(FIRST_SAVE_AT));
    const user = await renderBuilder(textsAt("plan"));
    await writeInto(user, `${FOCUS} (optional)`, "◆ accent pe tehnică");
    const chooseLanguageFromTexts = async (name: "English" | "Romanian") => {
      await switchTo(user, "Structure");
      await chooseLanguage(user, name);
      await switchTo(user, "Texts");
    };

    // act
    await chooseLanguageFromTexts("Romanian");

    // assert
    expect(
      screen.getByRole("heading", {
        name: documentWordingOf("ro").glance.heading,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("◆ accent pe tehnică")).toBeInTheDocument();

    // act
    await chooseLanguageFromTexts("English");

    // assert
    expect(
      screen.getByRole("heading", {
        name: documentWordingOf("en").glance.heading,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("◆ accent pe tehnică")).toBeInTheDocument();
  });
});
