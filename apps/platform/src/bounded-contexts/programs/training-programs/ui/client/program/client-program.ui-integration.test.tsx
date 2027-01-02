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
  createBrowserRouter,
  RouterProvider,
  useLoaderData,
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

import type {
  Block,
  LibraryExercise,
  NutritionItem,
  ProgramContent,
  VersionNutrition,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { clientAction as writeRecipeSwap } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/client/own-recipe-swap";
import type { OwnProgramView } from "~/bounded-contexts/programs/training-programs/public/own-program";
import {
  ownExerciseVideoPath,
  TRAINING_PROGRAMS_API_PATHS,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { VersionNutritionView } from "~/bounded-contexts/programs/training-programs/public/program-page";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";
import {
  examplePublishedPage,
  type PublishedProgramPage,
} from "~test-support/published-program-page";
import {
  openedVersions,
  spokenText,
  timelineWeek,
  viewerIsIn,
  weekHeading,
  weekSection,
} from "~test-support/program-reader";
import {
  everyDayLunchNutrition,
  notesOnlyNutrition,
  SWAPPABLE_PILAF,
  TUNA_RICE_BOWL,
  TURKEY_WRAP,
} from "~test-support/version-nutrition";
import { matchesNarrowerThan, stubMatchMedia } from "~test-support/viewport";

import { ClientProgram } from "./client-program";

type PublishedOwnProgram = Extract<OwnProgramView, { state: "published" }>;

type RecipeSwap = VersionNutritionView["swaps"][number];

const server = setupServer();

const WEDNESDAY_16_DECEMBER = "2026-12-16T10:00:00.000Z";
const NUTRITION_OF_VERSION_ONE = {
  versionNumber: 1,
  nutrition: {
    ...notesOnlyNutrition("Eat well."),
    targets: {
      dailyCalories: 2140,
      macroShares: { protein: 30, carbs: 40, fat: 30 },
    },
  },
  swaps: [],
};
const SQUAT_VIDEO = ownExerciseVideoPath("squat", "video-1");

let renderedRouter: ReturnType<typeof createBrowserRouter> | undefined;

beforeEach(() => {
  viewerIsIn("Europe/Bucharest");
  Element.prototype.scrollIntoView = () => {};
  stubMatchMedia(() => false);
});

afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
  vi.restoreAllMocks();
  renderedRouter?.dispose();
  renderedRouter = undefined;
  window.history.replaceState(null, "", "/");
});

function ownProgramOf(page: PublishedProgramPage): PublishedOwnProgram {
  return {
    state: "published",
    plan: page.plan,
    reading: page.reading,
    versions: [
      { number: 1, publishedAt: page.plan.publishedAt, changeNote: "" },
    ],
    whatChanged: null,
    nutrition: [],
  };
}

function withExercises(
  page: PublishedProgramPage,
  change: (exercise: LibraryExercise) => Partial<LibraryExercise>,
): PublishedProgramPage {
  return {
    ...page,
    reading: {
      ...page.reading,
      libraryExercises: page.reading.libraryExercises.map((exercise) => ({
        ...exercise,
        ...change(exercise),
      })),
    },
  };
}

function withSquatDetails(
  page: PublishedProgramPage,
  squat: Partial<LibraryExercise>,
): PublishedProgramPage {
  const swap: LibraryExercise = {
    ...page.reading.libraryExercises[0],
    id: "goblet",
    name: "Goblet squat",
    equipment: ["Dumbbells"],
    archived: false,
  };
  const edited = withExercises(page, (exercise) =>
    exercise.id === "squat" ? squat : {},
  );
  const blocks = edited.reading.content.plan.blocks.map((block): Block => ({
    ...block,
    sessions: block.sessions.map((session) => ({
      ...session,
      rows: session.rows.map((row) => ({
        ...row,
        substitutions: ["goblet"],
      })),
    })),
  }));

  return {
    ...edited,
    reading: {
      ...edited.reading,
      content: { ...edited.reading.content, plan: { blocks } },
      libraryExercises: [...edited.reading.libraryExercises, swap],
    },
  };
}

function withMondaySessionNamed(
  page: PublishedProgramPage,
  name: string,
): PublishedProgramPage {
  const { content } = page.reading;
  const blocks = content.plan.blocks.map((block): Block => ({
    ...block,
    sessions: block.sessions.map((session) =>
      session.name === "Full Body A" ? { ...session, name } : session,
    ),
  }));

  return {
    ...page,
    reading: { ...page.reading, content: { ...content, plan: { blocks } } },
  };
}

function headingLevels(): number[] {
  return screen
    .getAllByRole("heading")
    .map((heading) => Number(heading.tagName.slice(1)));
}

const VERSION_TWO_PUBLISHED_AT = "2026-12-16T12:00:00.000Z";

function withTwoVersions(
  changeNote = "",
  content: Partial<ProgramContent> = {},
): PublishedOwnProgram {
  const page = examplePublishedPage({ now: WEDNESDAY_16_DECEMBER });

  return {
    ...ownProgramOf(withContent(page, content)),
    versions: [
      { number: 1, publishedAt: page.plan.publishedAt, changeNote: "" },
      { number: 2, publishedAt: VERSION_TWO_PUBLISHED_AT, changeNote },
    ],
  };
}

describe("the client's versions list", () => {
  it("shows no versions list while one version is published", async () => {
    // arrange, act
    await renderProgram(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

    // assert
    expect(screen.queryByRole("heading", { name: "Versions" })).toBeNull();
  });

  it("lists two published versions last on the page, newest first, each with its date", async () => {
    // arrange, act
    await renderOwnProgram(withTwoVersions());

    // assert
    const versions = await openedVersions();
    const regions = screen
      .getAllByRole("region")
      .filter((region) => region.parentElement?.closest("section") === null);
    expect(regions.at(-1)).toBe(versions);
    expect(
      within(versions)
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual([
      "Version 216 DecemberDownload PDF, version 2",
      "Version 14 DecemberDownload PDF, version 1",
    ]);
  });

  it("shows no state or button on a row", async () => {
    // arrange, act
    await renderOwnProgram(withTwoVersions());

    // assert
    const versions = await openedVersions();
    expect(within(versions).getAllByRole("listitem")).toHaveLength(2);
    expect(within(versions).queryByText("Published")).toBeNull();
    expect(within(versions).queryByText("Superseded")).toBeNull();
    expect(
      within(versions)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Versions"]);
  });

  it("opens Versions from the keyboard", async () => {
    // arrange
    const user = userEvent.setup();
    await renderOwnProgram(withTwoVersions());
    const versions = screen.getByRole("region", { name: "Versions" });
    const closedRows = within(versions).queryAllByRole("listitem");
    within(versions).getByRole("button", { name: "Versions" }).focus();

    // act
    await user.keyboard("{Enter}");

    // assert
    expect(closedRows).toEqual([]);
    expect(
      within(versions)
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual([
      "Version 216 DecemberDownload PDF, version 2",
      "Version 14 DecemberDownload PDF, version 1",
    ]);
  });

  async function versionRows(): Promise<HTMLElement[]> {
    return within(await openedVersions()).getAllByRole("listitem");
  }

  it("prints a version's change note under its line and none where none was written", async () => {
    // arrange, act
    await renderOwnProgram(withTwoVersions("Squats moved to Friday."));

    // assert
    const rows = await versionRows();
    expect(rows.map((row) => row.textContent)).toEqual([
      "Version 216 DecemberSquats moved to Friday.Download PDF, version 2",
      "Version 14 DecemberDownload PDF, version 1",
    ]);
    expect(rows[1]?.querySelectorAll("p")).toHaveLength(1);
  });

  it("keeps a two-line note as two paragraphs and never shows asterisks", async () => {
    // arrange, act
    await renderOwnProgram(
      withTwoVersions("**Squats moved to Friday.**\nSteps raised to 8,000."),
    );

    // assert
    const [row] = (await versionRows()) as [HTMLElement];
    expect(within(row).getByText("Squats moved to Friday.").tagName).toBe(
      "STRONG",
    );
    expect(row.querySelectorAll("p")).toHaveLength(3);
    expect(row.textContent).not.toContain("*");
  });

  it("prints no paragraph for a note of only white space", async () => {
    // arrange, act
    await renderOwnProgram(withTwoVersions(" \n "));

    // assert
    const [row] = (await versionRows()) as [HTMLElement];
    expect(row.querySelectorAll("p")).toHaveLength(1);
  });

  it("prints markup-like text as text", async () => {
    // arrange, act
    await renderOwnProgram(withTwoVersions("<b>heavy</b> squats"));

    // assert
    const [row] = (await versionRows()) as [HTMLElement];
    expect(within(row).getByText("<b>heavy</b> squats")).toBeInTheDocument();
    expect(row.querySelector("b")).toBeNull();
  });

  it("shows a note with no break in it whole, as one unbroken word", async () => {
    // arrange
    const unbroken = "Squats".repeat(40);

    // act
    await renderOwnProgram(withTwoVersions(unbroken));

    // assert
    const [row] = (await versionRows()) as [HTMLElement];
    expect(within(row).getByText(unbroken)).toBeInTheDocument();
  });

  it("gives every row of her versions list Download PDF named with its version, leading to /client/program/document/<number>", async () => {
    // arrange, act
    await renderOwnProgram(withTwoVersions());

    // assert
    const versions = await openedVersions();
    const links = within(versions).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/client/program/document/2",
      "/client/program/document/1",
    ]);
    expect(
      within(versions).getByRole("link", { name: "Download PDF, version 2" }),
    ).toBeInTheDocument();
    expect(
      within(versions).getByRole("link", { name: "Download PDF, version 1" }),
    ).toBeInTheDocument();
  });
});

describe("the switch between Training and Nutrition", () => {
  it("is absent while no version has nutrition, even when the address asks for it", async () => {
    // arrange, act
    await renderProgram(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      "/?view=nutrition",
    );

    // assert
    expect(screen.queryByRole("tab", { name: "Nutrition" })).toBeNull();
    expect(screen.getAllByRole("tablist")).toHaveLength(1);
    expect(
      within(screen.getByRole("tabpanel")).getByRole("heading", { level: 3 }),
    ).toHaveTextContent("Easy walk");
  });

  it("is absent when only an older version has nutrition", async () => {
    // arrange, act
    await renderOwnProgram(
      {
        ...withTwoVersions(),
        plan: {
          ...examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }).plan,
          versionNumber: 2,
        },
        nutrition: [NUTRITION_OF_VERSION_ONE],
      },
      "/?view=nutrition",
    );

    // assert
    expect(screen.queryByRole("tab", { name: "Nutrition" })).toBeNull();
    expect(
      within(screen.getByRole("tabpanel")).getByRole("heading", { level: 3 }),
    ).toHaveTextContent("Easy walk");
  });

  it("stands above the week card and opens on Training", async () => {
    // arrange, act
    await renderWithNutrition("/");

    // assert
    const views = screen.getByRole("tablist", { name: "View" });
    expect(
      within(views)
        .getAllByRole("tab")
        .map((tab) => [tab.textContent, tab.getAttribute("aria-selected")]),
    ).toEqual([
      ["Training", "true"],
      ["Nutrition", "false"],
    ]);
    expect(
      views.compareDocumentPosition(weekHeading()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      within(screen.getByRole("tabpanel")).getByRole("heading", { level: 3 }),
    ).toHaveTextContent("Easy walk");
  });

  it("shows Nutrition from the keyboard, in place of the day's training, and keeps the week and the day", async () => {
    // arrange
    const user = userEvent.setup();
    await renderWithNutrition("/?week=3&day=mon");
    const training = screen.getByRole("tab", { name: "Training" });
    act(() => training.focus());

    // act
    await user.keyboard("{ArrowRight}");

    // assert
    const nutrition = screen.getByRole("tab", { name: "Nutrition" });
    expect(nutrition).toHaveFocus();
    expect(nutrition).toHaveAttribute("aria-selected", "true");
    expect(training).toHaveAttribute("aria-selected", "false");
    expect(screen.queryByRole("heading", { name: "Full Body A" })).toBeNull();
    expect(weekHeading()).toHaveTextContent("Plan week 3 of 11");
    expect(
      screen.getByRole("tab", { name: /^Monday 21 December/ }),
    ).toHaveAttribute("aria-selected", "true");
  });

  it.each(["/", "/?view=nutrition", "/?week=11"])(
    "names the part of the page it changes, with no id used twice, at %s",
    async (address) => {
      // arrange, act
      await renderWithNutrition(address);

      // assert
      const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id);
      const controlled = within(screen.getByRole("tablist", { name: "View" }))
        .getAllByRole("tab")
        .map((tab) =>
          document.getElementById(tab.getAttribute("aria-controls") ?? ""),
        );
      expect(new Set(ids).size).toBe(ids.length);
      expect(controlled[0]).toContainElement(screen.getByRole("tabpanel"));
      expect(controlled[1]).toBe(controlled[0]);
    },
  );

  it("shows the unwritten block in both views", async () => {
    // arrange
    const user = userEvent.setup();
    await renderWithNutrition("/?week=11");
    const inTraining = screen.queryByText("This block isn't written yet");

    // act
    await user.click(screen.getByRole("tab", { name: "Nutrition" }));

    // assert
    expect(inTraining).toBeInTheDocument();
    expect(screen.getByText("This block isn't written yet")).toBeVisible();
    expect(screen.queryByText("Coach's notes")).toBeNull();
    expect(screen.queryByText("Eat well.")).toBeNull();
  });

  it("keeps Lifestyle under the day in Nutrition", async () => {
    // arrange, act
    await renderWithNutrition("/?view=nutrition");

    // assert
    expect(
      screen
        .getByRole("tabpanel")
        .compareDocumentPosition(
          screen.getByRole("button", { name: "Lifestyle" }),
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe("the recipes in the day's meals", () => {
  it("open the recipe page of the version the day is read from, in the week she reads", async () => {
    // arrange, act
    await renderOwnProgram(
      withMealsInTwoVersions(),
      "/?week=3&day=mon&view=nutrition",
    );

    // assert
    expect(
      screen.getByRole("link", { name: "Chicken pilaf 35 min" }),
    ).toHaveAttribute("href", "/client/recipes/pilaf-2?version=2&week=3");
  });

  it("follow the week she chooses on the page, and name none in the current week", async () => {
    // arrange
    const user = userEvent.setup();
    await renderOwnProgram(withMealsInTwoVersions(), "/?week=3&view=nutrition");

    // act
    await user.click(screen.getByRole("button", { name: "Next week" }));
    const inWeekFour = recipeLink().getAttribute("href");
    await user.click(screen.getByRole("button", { name: "This week" }));
    const inCurrentWeek = recipeLink().getAttribute("href");

    // assert
    expect(inWeekFour).toBe("/client/recipes/pilaf-2?version=2&week=4");
    expect(inCurrentWeek).toBe("/client/recipes/pilaf-2?version=2");
  });

  it("open version 1 from a day before version 2 was published", async () => {
    // arrange, act
    await renderOwnProgram(
      withMealsInTwoVersions(),
      "/?day=tue&view=nutrition",
    );

    // assert
    expect(recipeLink()).toHaveAttribute(
      "href",
      "/client/recipes/pilaf-1?version=1",
    );
  });

  it("are the only food that opens anything", async () => {
    // arrange, act
    await renderOwnProgram(withMealsInTwoVersions(), "/?view=nutrition");

    // assert
    const day = within(screen.getByRole("tabpanel"));
    expect(day.getByText("Apple")).toBeVisible();
    expect(day.getAllByRole("link")).toEqual([recipeLink()]);
  });

  it("each open their own copy when a meal holds the same recipe twice", async () => {
    // arrange
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    // act
    await renderOwnProgram(
      withMealsInTwoVersions([
        { ...PILAF, id: "first-pilaf" },
        { ...PILAF, id: "second-pilaf" },
      ]),
      "/?view=nutrition",
    );

    // assert
    expect(
      screen
        .getAllByRole("link", { name: "Chicken pilaf 35 min" })
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      "/client/recipes/first-pilaf?version=2",
      "/client/recipes/second-pilaf?version=2",
    ]);
    expect(consoleError).not.toHaveBeenCalled();
  });
});

const PILAF = {
  id: "pilaf-2",
  kind: "recipe",
  name: "Chicken pilaf",
  icon: null,
  minutes: 35,
  calories: 596,
  alternatives: [],
} satisfies NutritionItem;
const APPLE: NutritionItem = {
  kind: "food",
  name: "Apple",
  icon: "apple",
  grams: 92,
  calories: 48,
};

function recipeLink(): HTMLElement {
  return screen.getByRole("link", { name: /^Chicken pilaf/ });
}

function everyDayLunchOf(items: NutritionItem[]): VersionNutrition {
  const lunch = {
    id: "lunch",
    name: "Lunch",
    time: "12:30",
    calories: items.reduce((sum, { calories }) => sum + calories, 0),
    items,
  };

  return {
    ...notesOnlyNutrition(""),
    mealWeek: {
      mon: [lunch],
      tue: [lunch],
      wed: [lunch],
      thu: [lunch],
      fri: [lunch],
      sat: [lunch],
      sun: [lunch],
    },
  };
}

function withMealsInTwoVersions(
  itemsOfVersionTwo: NutritionItem[] = [PILAF, APPLE],
): PublishedOwnProgram {
  const program = withTwoVersions();

  return {
    ...program,
    plan: { ...program.plan, versionNumber: 2 },
    nutrition: [
      {
        versionNumber: 1,
        nutrition: everyDayLunchOf([{ ...PILAF, id: "pilaf-1" }]),
        swaps: [],
      },
      {
        versionNumber: 2,
        nutrition: everyDayLunchOf(itemsOfVersionTwo),
        swaps: [],
      },
    ],
  };
}

async function renderWithNutrition(address: string) {
  const page = withContent(
    examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
    { lifestyleNotes: "Sleep well." },
  );

  await renderOwnProgram(
    { ...ownProgramOf(page), nutrition: [NUTRITION_OF_VERSION_ONE] },
    address,
  );
}

const MONDAY_28_DECEMBER = "2026-12-28T10:00:00.000Z";
const TUESDAY_29_DECEMBER = "2026-12-29T10:00:00.000Z";
const SWAP_ROUTE = `*${TRAINING_PROGRAMS_API_PATHS.ownRecipeSwap}`;
const SOUP: NutritionItem = {
  ...SWAPPABLE_PILAF,
  id: "soup",
  name: "Tomato soup",
  alternatives: [],
};
const SWAPPED_TO_TUNA = {
  day: "2026-12-28",
  placedRecipeId: "pilaf",
  alternativeId: "tuna-bowl",
};
const OMELETTE: NutritionItem = {
  ...SWAPPABLE_PILAF,
  id: "omelette",
  name: "Veggie omelette",
  alternatives: [TURKEY_WRAP],
};
const SWAPPED_TO_WRAP = {
  day: "2026-12-28",
  placedRecipeId: "omelette",
  alternativeId: "turkey-wrap",
};
const DAY_PASSED = "This day has passed, so it can no longer be changed.";
const PLAN_CHANGED =
  "Your plan has changed. Close this and look at the day again.";
const NOT_OFFERED = "That recipe is no longer available. Choose another.";
const SWAP_FAILED = "We could not save your swap. Try again.";
const UNDO_FAILED = "We could not undo your swap. Try again.";

type SwapRequest = { method: string; version: string; body: unknown };

type ServedNutrition = {
  now?: string;
  items?: NutritionItem[];
  swaps?: RecipeSwap[];
};

/** What her program loader answers; a swap route changes it as the server would. */
let served: PublishedOwnProgram;
let swapRequests: SwapRequest[];

/** Her plan on Monday 28 December, with the swappable Chicken pilaf and an Apple for lunch every day. */
function programWithLunch({
  now = MONDAY_28_DECEMBER,
  items,
  swaps = [],
}: ServedNutrition = {}): PublishedOwnProgram {
  return {
    ...ownProgramOf(examplePublishedPage({ now })),
    nutrition: [
      { versionNumber: 1, nutrition: everyDayLunchNutrition(items), swaps },
    ],
  };
}

/** Version 2, published that Monday morning, whose lunch is Tomato soup alone unless its nutrition is given. */
function programWithNewVersion(
  nutrition = everyDayLunchNutrition([SOUP]),
): PublishedOwnProgram {
  const program = programWithLunch();

  return {
    ...program,
    plan: { ...program.plan, versionNumber: 2 },
    versions: [
      ...program.versions,
      { number: 2, publishedAt: "2026-12-28T07:00:00.000Z", changeNote: "" },
    ],
    nutrition: [
      ...program.nutrition,
      {
        versionNumber: 2,
        nutrition,
        swaps: [],
      },
    ],
  };
}

function answerSwaps(
  method: "post" | "delete",
  answer: (request: SwapRequest) => Response | Promise<Response>,
) {
  server.use(
    http[method](SWAP_ROUTE, async ({ request, params }) => {
      const swapRequest = {
        method: request.method,
        version: String(params.version),
        body: await request.json(),
      };
      swapRequests.push(swapRequest);

      return answer(swapRequest);
    }),
  );
}

function keepSwaps() {
  answerSwaps("post", ({ body }) => {
    served = programWithLunch({ swaps: [body as RecipeSwap] });

    return HttpResponse.json({ outcome: "swapped" });
  });
  answerSwaps("delete", () => {
    served = programWithLunch();

    return HttpResponse.json({ outcome: "undone" });
  });
}

function refuseSwaps(
  method: "post" | "delete",
  refusal: { reason: string; leaving: PublishedOwnProgram },
) {
  answerSwaps(method, () => {
    served = refusal.leaving;

    return HttpResponse.json(
      { outcome: "refused", reason: refusal.reason },
      { status: 409 },
    );
  });
}

function ServedProgram() {
  return <ClientProgram view={useLoaderData<PublishedOwnProgram>()} />;
}

async function renderServed(
  program: PublishedOwnProgram,
  address = "/?day=mon&view=nutrition",
) {
  served = program;
  window.history.replaceState(null, "", address);
  const router = createBrowserRouter([
    { Component: ServedProgram, loader: () => served, path: "/" },
    {
      action: frameworkModeAction(writeRecipeSwap),
      path: TRAINING_PROGRAMS_API_PATHS.ownRecipeSwap,
    },
  ]);
  renderedRouter = router;

  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", {
    level: 2,
    name: /^Plan week \d+ of 11$/,
  });

  return userEvent.setup();
}

function shownDay() {
  return within(screen.getByRole("tabpanel"));
}

function swapButton(): HTMLElement {
  return shownDay().getByRole("button", { name: "Swap Chicken pilaf" });
}

function undoOf(alternativeName: string): HTMLElement {
  return shownDay().getByRole("button", {
    name: `Undo swap to ${alternativeName}`,
  });
}

function undoButton(): HTMLElement {
  return undoOf("Tuna rice bowl");
}

type MomentSaid = { chooserShown: boolean; focused: Element | null };

/** What the page was like at the moment a status was said. */
function momentSaid(message: string): Promise<MomentSaid> {
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      const statuses = screen.queryAllByRole("status", { hidden: true });
      if (!statuses.some((status) => status.textContent === message)) return;

      observer.disconnect();
      resolve({
        chooserShown: screen.queryByRole("dialog", { hidden: true }) !== null,
        focused: document.activeElement,
      });
    });
    observer.observe(document.body, {
      characterData: true,
      childList: true,
      subtree: true,
    });
  });
}

async function openChooser(user: ReturnType<typeof userEvent.setup>) {
  await user.click(swapButton());

  return screen.findByRole("dialog", { name: "Swap Chicken pilaf" });
}

function choice(dialog: HTMLElement, name: string): HTMLElement {
  return within(dialog).getByRole("radio", { name: new RegExp(`^${name}`) });
}

function useButton(dialog: HTMLElement): HTMLElement {
  return within(dialog).getByRole("button", { name: /^(Use |Saving…)/ });
}

/** What a sighted reader sees of an element: its text without what only a screen reader is given. */
function shownText(element: HTMLElement): string {
  const copy = element.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(".sr-only").forEach((spoken) => {
    spoken.remove();
  });

  return copy.textContent.trim();
}

function announcements(): (string | null)[] {
  return screen.getAllByRole("status").map((status) => status.textContent);
}

async function chooserClosed() {
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}

function lunchCalories(): string | null | undefined {
  return shownDay().getByText("Lunch").nextElementSibling?.textContent;
}

function targetCalories(): string | null | undefined {
  return shownDay().getAllByRole("term")[0].nextElementSibling?.textContent;
}

describe("swapping a recipe on her Nutrition day", () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: "error" });
  });

  beforeEach(() => {
    swapRequests = [];
    keepSwaps();
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  describe("the swap button", () => {
    it("stands on a recipe of today that has alternatives, and on no other recipe or food", async () => {
      // arrange, act
      await renderServed(
        programWithLunch({ items: [SWAPPABLE_PILAF, SOUP, APPLE] }),
        "/?view=nutrition",
      );

      // assert
      expect(shownDay().getAllByRole("button")).toEqual([swapButton()]);
      expect(
        shownDay().getByRole("link", { name: "Chicken pilaf 35 min" })
          .nextElementSibling,
      ).toBe(swapButton());
    });

    it("stands on a later day too", async () => {
      // arrange, act
      await renderServed(programWithLunch(), "/?day=wed&view=nutrition");

      // assert
      expect(swapButton()).toBeVisible();
    });

    it("is gone from a day that has passed", async () => {
      // arrange, act
      await renderServed(programWithLunch(), "/?day=sun&view=nutrition");

      // assert
      expect(
        shownDay().getByRole("link", { name: "Chicken pilaf 35 min" }),
      ).toBeVisible();
      expect(shownDay().queryByRole("button")).toBeNull();
    });
  });

  describe("the chooser", () => {
    it("opens as a dialog named after the recipe, on the date alone, with the first alternative chosen and focused", async () => {
      // arrange
      const user = await renderServed(programWithLunch());

      // act
      const dialog = await openChooser(user);

      // assert
      expect(dialog).toHaveAccessibleDescription(
        "Monday 28 Dec only · 596 kcal",
      );
      const choices = within(dialog).getAllByRole("radio");
      expect(choices).toEqual([
        choice(dialog, "Tuna rice bowl"),
        choice(dialog, "Turkey wrap"),
      ]);
      expect(
        choices.map((radio) => radio.closest("label")?.textContent),
      ).toEqual([
        "Tuna rice bowl638 kcal · 20 min",
        "Turkey wrap644 kcal · 15 min",
      ]);
      expect(choice(dialog, "Tuna rice bowl")).toBeChecked();
      expect(choice(dialog, "Tuna rice bowl")).toHaveFocus();
      expect(choice(dialog, "Turkey wrap")).not.toBeChecked();
      expect(
        within(dialog).getByText("Your coach can see your swaps."),
      ).toBeVisible();
      expect(useButton(dialog)).toHaveTextContent(/^Use Tuna rice bowl$/);
      expect(within(dialog).queryByRole("alert")).toBeNull();
      expect(
        within(dialog).queryByRole("button", { name: "Cancel" }),
      ).toBeNull();
    });

    it("leaves the time out for an alternative that has none", async () => {
      // arrange
      const user = await renderServed(
        programWithLunch({
          items: [
            {
              ...SWAPPABLE_PILAF,
              alternatives: [{ ...TUNA_RICE_BOWL, minutes: 0 }],
            },
          ],
        }),
      );

      // act
      const dialog = await openChooser(user);

      // assert
      expect(
        choice(dialog, "Tuna rice bowl").closest("label"),
      ).toHaveTextContent(/^Tuna rice bowl638 kcal$/);
    });

    it("names its button after the alternative she chooses", async () => {
      // arrange
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);

      // act
      await user.click(within(dialog).getByText("Turkey wrap"));

      // assert
      expect(choice(dialog, "Turkey wrap")).toBeChecked();
      expect(useButton(dialog)).toHaveTextContent(/^Use Turkey wrap$/);
    });

    it("moves the choice with the arrow keys", async () => {
      // arrange
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);

      // act
      await user.keyboard("{ArrowDown>}");
      await waitFor(() => expect(choice(dialog, "Turkey wrap")).toHaveFocus());
      const afterDown = useButton(dialog).textContent;
      await user.keyboard("{/ArrowDown}{ArrowUp>}");

      // assert
      await waitFor(() =>
        expect(choice(dialog, "Tuna rice bowl")).toHaveFocus(),
      );
      expect(afterDown).toBe("Use Turkey wrap");
      expect(useButton(dialog)).toHaveTextContent(/^Use Tuna rice bowl$/);
    });

    it("closes without a swap and hands focus back to the swap button", async () => {
      // arrange
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);

      // act
      await user.click(within(dialog).getByRole("button", { name: "Close" }));

      // assert
      await chooserClosed();
      await waitFor(() => expect(swapButton()).toHaveFocus());
      expect(swapRequests).toEqual([]);
    });

    it("is a sheet with its own Close on a phone, and still lands focus on Undo", async () => {
      // arrange
      stubMatchMedia((query) => matchesNarrowerThan(query, 390));
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);
      const sheetHandle = within(dialog).queryByTestId("sheet-handle");
      const closes = within(dialog).getAllByRole("button", { name: "Close" });

      // act
      await user.click(useButton(dialog));

      // assert
      expect(sheetHandle).not.toBeNull();
      expect(closes).toHaveLength(1);
      await chooserClosed();
      await waitFor(() => expect(undoButton()).toHaveFocus());
    });
  });

  describe("confirming the swap", () => {
    it("sends the date, the recipe and the alternative for the version of that day", async () => {
      // arrange
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);

      // act
      await user.click(useButton(dialog));

      // assert
      await chooserClosed();
      expect(swapRequests).toEqual([
        {
          method: "POST",
          version: "1",
          body: {
            day: "2026-12-28",
            placedRecipeId: "pilaf",
            alternativeId: "tuna-bowl",
          },
        },
      ]);
    });

    it("shows the alternative in the row, marked Swapped, and opens its recipe", async () => {
      // arrange
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);

      // act
      await user.click(useButton(dialog));

      // assert
      await chooserClosed();
      expect(
        shownDay().getByRole("link", {
          name: "Tuna rice bowl 20 min · Swapped",
        }),
      ).toHaveAttribute("href", "/client/recipes/tuna-bowl?version=1");
      expect(shownDay().queryByText("Chicken pilaf")).toBeNull();
      expect(shownDay().queryByRole("button", { name: /^Swap / })).toBeNull();
    });

    it("counts the alternative in the meal and leaves the day's targets as they were", async () => {
      // arrange
      const user = await renderServed(programWithLunch());
      const before = { lunch: lunchCalories(), targets: targetCalories() };
      const dialog = await openChooser(user);

      // act
      await user.click(useButton(dialog));

      // assert
      await chooserClosed();
      expect(before).toEqual({ lunch: "644 kcal", targets: "2,140" });
      expect(lunchCalories()).toBe("686 kcal");
      expect(targetCalories()).toBe("2,140");
    });

    it("lands focus on the row's Undo, which reads Undo, and says what she swapped to", async () => {
      // arrange
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);

      // act
      await user.click(useButton(dialog));

      // assert
      await chooserClosed();
      await waitFor(() => expect(undoButton()).toHaveFocus());
      expect(spokenText(undoButton())).toBe("Undo swap to Tuna rice bowl");
      expect(shownText(undoButton())).toBe("Undo");
      await waitFor(() =>
        expect(announcements()).toContain("Swapped to Tuna rice bowl"),
      );
    });

    it("says what she swapped to only once the sheet has gone and focus is on the row's Undo", async () => {
      // arrange
      stubMatchMedia((query) => matchesNarrowerThan(query, 390));
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);
      const said = momentSaid("Swapped to Tuna rice bowl");

      // act
      await user.click(useButton(dialog));
      const moment = await said;

      // assert
      expect(moment.chooserShown).toBe(false);
      expect(moment.focused).toBe(undoButton());
    });

    it("sends the alternative she chose", async () => {
      // arrange
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);
      await user.click(choice(dialog, "Turkey wrap"));

      // act
      await user.click(useButton(dialog));

      // assert
      await chooserClosed();
      expect(swapRequests[0].body).toMatchObject({
        alternativeId: "turkey-wrap",
      });
      await waitFor(() =>
        expect(announcements()).toContain("Swapped to Turkey wrap"),
      );
    });

    it("says Saving, locks the choices and hides Close until the answer arrives, and sends once", async () => {
      // arrange
      let answer!: () => void;
      const held = new Promise<void>((release) => {
        answer = release;
      });
      answerSwaps("post", async ({ body }) => {
        await held;
        served = programWithLunch({ swaps: [body as RecipeSwap] });

        return HttpResponse.json({ outcome: "swapped" });
      });
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);

      // act
      await user.click(useButton(dialog));
      await user.click(useButton(dialog));

      // assert
      const saving = useButton(dialog);
      expect(saving).toHaveTextContent(/^Saving…$/);
      expect(saving).toHaveAttribute("aria-busy", "true");
      expect(saving).toHaveAttribute("aria-disabled", "true");
      expect(saving).toBeEnabled();
      expect(saving).toHaveFocus();
      for (const radio of within(dialog).getAllByRole("radio")) {
        expect(radio).toBeDisabled();
      }
      expect(
        within(dialog).queryByRole("button", { name: "Close" }),
      ).toBeNull();
      await user.keyboard("{Escape}");
      expect(dialog).toBeVisible();

      answer();
      await chooserClosed();
      expect(swapRequests).toHaveLength(1);
    });
  });

  describe("a swap that is refused or fails", () => {
    it.each([
      {
        reason: "day-passed",
        line: DAY_PASSED,
        leaving: () => programWithLunch({ now: TUESDAY_29_DECEMBER }),
      },
      {
        reason: "plan-changed",
        line: PLAN_CHANGED,
        leaving: () => programWithNewVersion(),
      },
      {
        reason: "not-offered",
        line: NOT_OFFERED,
        leaving: () =>
          programWithLunch({
            items: [{ ...SWAPPABLE_PILAF, alternatives: [] }, APPLE],
          }),
      },
    ])(
      "says why in the open chooser when the answer is $reason and nothing can be chosen any more, keeping the last choices locked",
      async ({ reason, line, leaving }) => {
        // arrange
        refuseSwaps("post", { reason, leaving: leaving() });
        const user = await renderServed(programWithLunch());
        const dialog = await openChooser(user);

        // act
        await user.click(useButton(dialog));

        // assert
        expect(await within(dialog).findByRole("alert")).toHaveTextContent(
          line,
        );
        const radios = within(dialog).getAllByRole("radio");
        expect(radios).toEqual([
          choice(dialog, "Tuna rice bowl"),
          choice(dialog, "Turkey wrap"),
        ]);
        for (const radio of radios) {
          expect(radio).toBeDisabled();
        }
        expect(useButton(dialog)).toHaveTextContent(/^Use Tuna rice bowl$/);
        expect(useButton(dialog)).toHaveAttribute("aria-disabled", "true");
        expect(useButton(dialog)).toHaveFocus();
        await user.click(useButton(dialog));
        expect(swapRequests).toHaveLength(1);
        expect(
          within(dialog).getByRole("button", { name: "Close" }),
        ).toBeVisible();
      },
    );

    it("shows the choices that are left when the one she chose is no longer offered", async () => {
      // arrange
      refuseSwaps("post", {
        reason: "not-offered",
        leaving: programWithLunch({
          items: [{ ...SWAPPABLE_PILAF, alternatives: [TURKEY_WRAP] }, APPLE],
        }),
      });
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);

      // act
      await user.click(useButton(dialog));

      // assert
      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        NOT_OFFERED,
      );
      expect(within(dialog).getAllByRole("radio")).toEqual([
        choice(dialog, "Turkey wrap"),
      ]);
      expect(choice(dialog, "Turkey wrap")).toBeChecked();
      expect(choice(dialog, "Turkey wrap")).toBeEnabled();
      expect(useButton(dialog)).toHaveTextContent(/^Use Turkey wrap$/);
      expect(useButton(dialog)).not.toHaveAttribute("aria-disabled");
    });

    it("swaps to a choice that is left", async () => {
      // arrange
      refuseSwaps("post", {
        reason: "not-offered",
        leaving: programWithLunch({
          items: [{ ...SWAPPABLE_PILAF, alternatives: [TURKEY_WRAP] }, APPLE],
        }),
      });
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);
      await user.click(useButton(dialog));
      await within(dialog).findByRole("alert");
      keepSwaps();

      // act
      await user.click(useButton(dialog));

      // assert
      await chooserClosed();
      expect(swapRequests[1].body).toMatchObject({
        alternativeId: "turkey-wrap",
      });
    });

    it("keeps her choice and lets her try again when the swap could not be sent", async () => {
      // arrange
      answerSwaps("post", () => HttpResponse.error());
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);
      await user.click(choice(dialog, "Turkey wrap"));

      // act
      await user.click(useButton(dialog));

      // assert
      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        SWAP_FAILED,
      );
      expect(choice(dialog, "Turkey wrap")).toBeChecked();
      expect(choice(dialog, "Turkey wrap")).toBeEnabled();
      expect(useButton(dialog)).toHaveTextContent(/^Use Turkey wrap$/);
      expect(useButton(dialog)).not.toHaveAttribute("aria-disabled");
      expect(useButton(dialog)).toHaveFocus();
    });

    it("drops the line when she tries again", async () => {
      // arrange
      answerSwaps("post", () => HttpResponse.error());
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);
      await user.click(useButton(dialog));
      await within(dialog).findByRole("alert");
      keepSwaps();

      // act
      await user.click(useButton(dialog));

      // assert
      await chooserClosed();
      expect(swapRequests).toHaveLength(2);
      expect(undoButton()).toBeVisible();
    });

    it("drops the line when she closes the chooser and opens it again", async () => {
      // arrange
      answerSwaps("post", () => HttpResponse.error());
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);
      await user.click(useButton(dialog));
      await within(dialog).findByRole("alert");
      await user.click(within(dialog).getByRole("button", { name: "Close" }));
      await chooserClosed();

      // act
      const reopened = await openChooser(user);

      // assert
      expect(within(reopened).queryByRole("alert")).toBeNull();
    });

    it("hands focus to the recipe's link on closing when its swap button is gone", async () => {
      // arrange
      refuseSwaps("post", {
        reason: "day-passed",
        leaving: programWithLunch({ now: TUESDAY_29_DECEMBER }),
      });
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);
      await user.click(useButton(dialog));
      await within(dialog).findByRole("alert");

      // act
      await user.click(within(dialog).getByRole("button", { name: "Close" }));

      // assert
      await chooserClosed();
      expect(shownDay().queryByRole("button")).toBeNull();
      await waitFor(() =>
        expect(
          shownDay().getByRole("link", { name: "Chicken pilaf 35 min" }),
        ).toHaveFocus(),
      );
    });

    it("hands focus to the day's heading on closing when the recipe is gone", async () => {
      // arrange
      refuseSwaps("post", {
        reason: "plan-changed",
        leaving: programWithNewVersion(),
      });
      const user = await renderServed(programWithLunch());
      const dialog = await openChooser(user);
      await user.click(useButton(dialog));
      await within(dialog).findByRole("alert");

      // act
      await user.click(within(dialog).getByRole("button", { name: "Close" }));

      // assert
      await chooserClosed();
      expect(shownDay().queryByText("Chicken pilaf")).toBeNull();
      await waitFor(() =>
        expect(
          shownDay().getByRole("heading", { name: "Today's targets" }),
        ).toHaveFocus(),
      );
    });
  });

  it("keeps the chooser and its problem when the new version has only notes, and hands focus to the day's tab on closing", async () => {
    // arrange
    refuseSwaps("post", {
      reason: "plan-changed",
      leaving: programWithNewVersion(notesOnlyNutrition("Eat slowly.")),
    });
    const user = await renderServed(programWithLunch());
    const dialog = await openChooser(user);

    // act
    await user.click(useButton(dialog));

    // assert
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      PLAN_CHANGED,
    );
    expect(screen.queryByText("Chicken pilaf")).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    await chooserClosed();
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /^Monday 28/ })).toHaveFocus(),
    );
  });

  describe("undoing a swap", () => {
    it("sends the date and the recipe to the same route", async () => {
      // arrange
      const user = await renderServed(
        programWithLunch({ swaps: [SWAPPED_TO_TUNA] }),
      );

      // act
      await user.click(undoButton());

      // assert
      await waitFor(() => expect(swapButton()).toBeVisible());
      expect(swapRequests).toEqual([
        {
          method: "DELETE",
          version: "1",
          body: { day: "2026-12-28", placedRecipeId: "pilaf" },
        },
      ]);
    });

    it("shows the planned recipe again, lands focus on its swap button and says the swap is undone", async () => {
      // arrange
      const user = await renderServed(
        programWithLunch({ swaps: [SWAPPED_TO_TUNA] }),
      );

      // act
      await user.click(undoButton());

      // assert
      await waitFor(() => expect(swapButton()).toHaveFocus());
      expect(
        shownDay().getByRole("link", { name: "Chicken pilaf 35 min" }),
      ).toBeVisible();
      expect(shownDay().queryByText(/Swapped|Tuna rice bowl/)).toBeNull();
      expect(lunchCalories()).toBe("644 kcal");
      await waitFor(() => expect(announcements()).toContain("Swap undone"));
    });

    it("keeps the row as it is and ignores more presses while the undo is being saved", async () => {
      // arrange
      let answer!: () => void;
      const held = new Promise<void>((release) => {
        answer = release;
      });
      answerSwaps("delete", async () => {
        await held;
        served = programWithLunch();

        return HttpResponse.json({ outcome: "undone" });
      });
      const user = await renderServed(
        programWithLunch({ swaps: [SWAPPED_TO_TUNA] }),
      );

      // act
      await user.click(undoButton());
      await user.click(undoButton());

      // assert
      expect(undoButton()).toHaveAttribute("aria-busy", "true");
      expect(undoButton()).toHaveAttribute("aria-disabled", "true");
      expect(undoButton()).toBeEnabled();
      expect(undoButton()).toHaveFocus();
      expect(shownText(undoButton())).toBe("Undo");
      expect(shownDay().getByText("Tuna rice bowl")).toBeVisible();

      answer();
      await waitFor(() => expect(swapButton()).toBeVisible());
      expect(swapRequests).toHaveLength(1);
    });

    it("ignores Undo on another recipe while one undo is being saved, and reports that undo under its own row", async () => {
      // arrange
      let answer!: () => void;
      const held = new Promise<void>((release) => {
        answer = release;
      });
      answerSwaps("delete", async () => {
        await held;

        return HttpResponse.error();
      });
      const user = await renderServed(
        programWithLunch({
          items: [SWAPPABLE_PILAF, OMELETTE],
          swaps: [SWAPPED_TO_TUNA, SWAPPED_TO_WRAP],
        }),
      );

      // act
      await user.click(undoOf("Tuna rice bowl"));
      await user.click(undoOf("Turkey wrap"));

      // assert
      expect(undoOf("Tuna rice bowl")).toHaveAttribute("aria-busy", "true");
      expect(undoOf("Turkey wrap")).not.toHaveAttribute("aria-busy");
      expect(undoOf("Turkey wrap")).toHaveAttribute("aria-disabled", "true");
      expect(undoOf("Turkey wrap")).toBeEnabled();

      answer();
      const problem = await shownDay().findByRole("alert");
      expect(problem).toHaveTextContent(UNDO_FAILED);
      expect(undoOf("Tuna rice bowl").closest("li")).toContainElement(problem);
      expect(undoOf("Turkey wrap").closest("li")).not.toContainElement(problem);
      await waitFor(() => expect(undoOf("Tuna rice bowl")).toHaveFocus());
      expect(undoOf("Turkey wrap")).not.toHaveAttribute("aria-disabled");
      expect(swapRequests).toEqual([
        {
          method: "DELETE",
          version: "1",
          body: { day: "2026-12-28", placedRecipeId: "pilaf" },
        },
      ]);
    });

    it("says under the row that it could not be undone, and keeps Undo", async () => {
      // arrange
      answerSwaps("delete", () => HttpResponse.error());
      const user = await renderServed(
        programWithLunch({ swaps: [SWAPPED_TO_TUNA] }),
      );

      // act
      await user.click(undoButton());

      // assert
      const problem = await shownDay().findByRole("alert");
      expect(problem).toHaveTextContent(UNDO_FAILED);
      expect(undoButton().closest("li")).toContainElement(problem);
      expect(undoButton().parentElement?.nextElementSibling).toBe(problem);
      expect(undoButton()).not.toHaveAttribute("aria-disabled");
      expect(undoButton()).toHaveFocus();
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("drops the line on the next undo", async () => {
      // arrange
      answerSwaps("delete", () => HttpResponse.error());
      const user = await renderServed(
        programWithLunch({ swaps: [SWAPPED_TO_TUNA] }),
      );
      await user.click(undoButton());
      await shownDay().findByRole("alert");
      keepSwaps();

      // act
      await user.click(undoButton());

      // assert
      await waitFor(() => expect(swapButton()).toHaveFocus());
      expect(shownDay().queryByRole("alert")).toBeNull();
    });

    it("drops the line when she opens another day", async () => {
      // arrange
      answerSwaps("delete", () => HttpResponse.error());
      const user = await renderServed(
        programWithLunch({ swaps: [SWAPPED_TO_TUNA] }),
      );
      await user.click(undoButton());
      await shownDay().findByRole("alert");

      // act
      await user.click(screen.getByRole("tab", { name: /^Tuesday 29/ }));
      await user.click(screen.getByRole("tab", { name: /^Monday 28/ }));

      // assert
      expect(undoButton()).toBeVisible();
      expect(shownDay().queryByRole("alert")).toBeNull();
    });

    it.each<[string, () => Response]>([
      ["is saved", () => HttpResponse.json({ outcome: "undone" })],
      ["fails", () => HttpResponse.error()],
    ])(
      "leaves focus on the day she opened meanwhile when the undo %s",
      async (_case, answerOf) => {
        // arrange
        let answer!: () => void;
        const held = new Promise<void>((release) => {
          answer = release;
        });
        answerSwaps("delete", async () => {
          await held;

          return answerOf();
        });
        const user = await renderServed(
          programWithLunch({
            swaps: [SWAPPED_TO_TUNA, { ...SWAPPED_TO_TUNA, day: "2026-12-29" }],
          }),
        );
        await user.click(undoButton());
        const tuesday = screen.getByRole("tab", { name: /^Tuesday 29/ });
        await user.click(tuesday);
        expect(undoButton()).toHaveAttribute("aria-disabled", "true");

        // act
        answer();

        // assert
        await waitFor(() =>
          expect(undoButton()).not.toHaveAttribute("aria-disabled"),
        );
        expect(tuesday).toHaveFocus();
      },
    );

    it("says under the row that the day has passed, and hands focus to the recipe's link once Undo is gone", async () => {
      // arrange
      refuseSwaps("delete", {
        reason: "day-passed",
        leaving: programWithLunch({
          now: TUESDAY_29_DECEMBER,
          swaps: [SWAPPED_TO_TUNA],
        }),
      });
      const user = await renderServed(
        programWithLunch({ swaps: [SWAPPED_TO_TUNA] }),
      );

      // act
      await user.click(undoButton());

      // assert
      expect(await shownDay().findByRole("alert")).toHaveTextContent(
        DAY_PASSED,
      );
      expect(shownDay().queryByRole("button")).toBeNull();
      await waitFor(() =>
        expect(
          shownDay().getByRole("link", {
            name: "Tuna rice bowl 20 min · Swapped",
          }),
        ).toHaveFocus(),
      );
    });
  });

  describe("a swap on a day that has passed", () => {
    it("shows what she chose, marked Swapped, with nothing to press", async () => {
      // arrange, act
      await renderServed(
        programWithLunch({
          swaps: [{ ...SWAPPED_TO_TUNA, day: "2026-12-27" }],
        }),
        "/?day=sun&view=nutrition",
      );

      // assert
      expect(
        shownDay().getByRole("link", {
          name: "Tuna rice bowl 20 min · Swapped",
        }),
      ).toHaveAttribute("href", "/client/recipes/tuna-bowl?version=1");
      expect(shownDay().queryByRole("button")).toBeNull();
    });
  });
});

describe("the client's program reading", () => {
  it("shows the week card, the day, Lifestyle, the plan and the versions in that order, without nutrition", async () => {
    // arrange
    const user = userEvent.setup();
    await renderOwnProgram(
      withTwoVersions("", {
        nutritionNotes: "Eat well.",
        lifestyleNotes: "Sleep well.",
      }),
    );
    const lifestyle = screen.getByRole("button", { name: "Lifestyle" });
    const closed = lifestyle.getAttribute("aria-expanded");
    const inOrder = [
      weekSection(),
      within(screen.getByRole("tabpanel")).getByRole("region"),
      lifestyle,
      screen.getByRole("heading", { name: "Plan" }),
      screen.getByRole("heading", { name: "Versions" }),
    ];

    // act
    await user.click(lifestyle);

    // assert
    inOrder.slice(1).forEach((part, index) => {
      expect(
        inOrder[index].compareDocumentPosition(part) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
    expect(weekSection()).toHaveTextContent("Plan week 2 of 11");
    expect(screen.queryByText("Eat well.")).toBeNull();
    expect(screen.queryByRole("heading", { name: /nutrition/i })).toBeNull();
    expect(closed).toBe("false");
    expect(lifestyle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Sleep well.")).toBeVisible();
  });

  it("keeps the lifestyle texts closed until she asks for them", async () => {
    // arrange, act
    await renderProgram(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      "/",
      { lifestyleNotes: "Sleep well." },
    );

    // assert
    expect(screen.getByRole("button", { name: "Lifestyle" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.queryByText("Sleep well.")).toBeNull();
  });

  it("shows no Lifestyle without lifestyle texts", async () => {
    // arrange, act
    await renderProgram(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      "/",
      { nutritionNotes: "Eat well." },
    );

    // assert
    expect(screen.queryByRole("button", { name: "Lifestyle" })).toBeNull();
    expect(screen.queryByText("Eat well.")).toBeNull();
  });

  it("offers Lifestyle in a week whose block is not written", async () => {
    // arrange, act
    await renderProgram(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      "/?week=11",
      { lifestyleNotes: "Sleep well." },
    );

    // assert
    const unwritten = screen.getByText("This block isn't written yet");
    expect(
      unwritten.compareDocumentPosition(
        screen.getByRole("button", { name: "Lifestyle" }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("reads the plan in her wording", async () => {
    // arrange, act
    await renderProgram(
      examplePublishedPage({
        now: WEDNESDAY_16_DECEMBER,
      }),
      "/",
      {
        header: {
          title: "",
          focus: "Build strength.",
          personalNote: "Proud of you.",
        },
      },
    );

    // assert
    expect(screen.getByText("Your focus")).toBeInTheDocument();
    expect(screen.getByText("A note from your coach")).toBeInTheDocument();
    expect(screen.queryByText("Focus")).toBeNull();
    expect(screen.queryByText("Personal note")).toBeNull();
  });

  it("names neither lead when none is written", async () => {
    // arrange, act
    await renderProgram(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

    // assert
    expect(weekHeading()).toHaveTextContent("Plan week 2 of 11");
    expect(screen.queryByText("Your focus")).toBeNull();
    expect(screen.queryByText("A note from your coach")).toBeNull();
  });

  it("says a block is not written yet in her wording", async () => {
    // arrange, act
    await renderProgram(
      examplePublishedPage({
        now: WEDNESDAY_16_DECEMBER,
        hypertrophy: { sessions: [] },
      }),
      "/?week=5",
    );

    // assert
    expect(weekHeading()).toHaveTextContent("Plan week 5 of 11");
    expect(screen.getByText("This block isn't written yet")).toBeVisible();
    expect(
      screen.getByText(
        "Your coach publishes each block before it starts. Hypertrophy starts on 1 January.",
      ),
    ).toBeVisible();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByRole("button", { name: /publish|write/i })).toBeNull();
  });

  it("opens an exercise's detail without a way into the library", async () => {
    // arrange
    const user = userEvent.setup();
    await renderProgram(
      withSquatDetails(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }), {
        videoPath: SQUAT_VIDEO,
        cues: "Brace first.",
        secondaryMuscles: ["Glutes"],
      }),
      "/?week=2&day=mon",
    );
    const name = screen.getByRole("button", { name: /^Back squat/ });

    // act
    await user.click(name);

    // assert
    const detail = await screen.findByRole("dialog", { name: "Back squat" });
    expect(within(detail).getByLabelText("Back squat video")).toHaveAttribute(
      "src",
      SQUAT_VIDEO,
    );
    expect(within(detail).getByText("Targets")).toBeVisible();
    expect(within(detail).getByText("Brace first.")).toBeVisible();
    expect(within(detail).getByText("Muscles worked")).toBeVisible();
    expect(within(detail).getByText("Barbell")).toBeVisible();
    expect(within(detail).getByText("Swaps")).toBeVisible();
    expect(
      within(detail).getByRole("list", { name: "Swaps for Back squat" }),
    ).toHaveTextContent("Goblet squat");
    expect(within(detail).getByText("How to progress")).toBeVisible();
    expect(
      within(detail).queryByRole("link", { name: "Edit in exercise library" }),
    ).toBeNull();

    await user.keyboard("{Escape}");
    expect(name).toHaveFocus();
  });

  it("says an exercise has no video when it has none", async () => {
    // arrange
    const user = userEvent.setup();
    await renderProgram(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      "/?week=2&day=mon",
    );

    // act
    await user.click(screen.getByRole("button", { name: /^Back squat/ }));

    // assert
    const detail = await screen.findByRole("dialog", { name: "Back squat" });
    expect(
      within(detail).getByText("No video for this exercise yet."),
    ).toBeVisible();
  });

  it("shows an archived exercise like any other, in the row, its description, its detail and its swaps", async () => {
    // arrange
    const user = userEvent.setup();
    const page = withExercises(
      withSquatDetails(
        examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
        {},
      ),
      () => ({ archived: true }),
    );
    await renderProgram(page, "/?week=2&day=mon");
    const name = screen.getByRole("button", { name: /^Back squat/ });

    // act
    await user.click(name);

    // assert
    const detail = await screen.findByRole("dialog", { name: "Back squat" });
    expect(name).toHaveAccessibleDescription("cues");
    expect(name.parentElement).not.toHaveTextContent("archived");
    expect(detail).not.toHaveTextContent(/archived/i);
    expect(within(detail).getByText("Targets")).toBeVisible();
    expect(
      within(detail).getByRole("list", { name: "Swaps for Back squat" }),
    ).toHaveTextContent(/^Goblet squatDumbbells$/);
  });

  it("shows nothing of the coach's side", async () => {
    // arrange, act
    await renderProgram(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

    // assert
    expect(weekHeading()).toHaveTextContent("Plan week 2 of 11");
    expect(screen.queryByText(/version \d/i)).toBeNull();
    expect(screen.queryByText("Continue draft")).toBeNull();
    expect(screen.queryByText(/publish/i)).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it.each([
    [
      "before day 1",
      "2026-12-03T10:00:00.000Z",
      "Plan week 1 of 11",
      "Starts 4 December",
    ],
    [
      "after the last day",
      "2027-02-19T12:00:00.000Z",
      "Plan week 11 of 11",
      "Ended 18 February",
    ],
  ])("opens %s on the nearest week", async (_case, now, heading, status) => {
    // arrange, act
    await renderProgram(examplePublishedPage({ now }));

    // assert
    expect(weekHeading()).toHaveTextContent(heading);
    expect(weekSection()).toHaveTextContent(status);
  });

  it.each([
    ["?week=0", "Plan week 1 of 11"],
    ["?week=99", "Plan week 11 of 11"],
    ["?week=abc&day=9", "Plan week 2 of 11"],
  ])("keeps a page for the address %s", async (search, heading) => {
    // arrange, act
    await renderProgram(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      `/${search}`,
    );

    // assert
    expect(weekHeading()).toHaveTextContent(heading);
  });

  it("has one h1 owner above it and headings that do not skip", async () => {
    // arrange, act
    await renderProgram(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

    // assert
    const levels = headingLevels();
    expect(levels).not.toContain(1);
    expect(levels[0]).toBe(2);
    levels.forEach((level, index) => {
      if (index > 0) expect(level).toBeLessThanOrEqual(levels[index - 1] + 1);
    });
  });

  it("says where she is in the plan and names no next check-in form day in the program's summary", async () => {
    // arrange, act
    await renderProgram(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

    // assert
    const plan = screen
      .getByRole("heading", { name: "Plan" })
      .closest("section");
    expect(plan).toHaveTextContent("Week 2 of 11");
    expect(plan).toHaveTextContent("ends 18 February");
    expect(plan).not.toHaveTextContent(/next check-in form/i);
    expect(plan).not.toHaveTextContent(/Mon 21 Dec/);
  });

  it("marks no day and shows no check-in form note in the week of 21 December", async () => {
    // arrange
    const user = userEvent.setup();
    await renderProgram(
      examplePublishedPage({ now: "2026-12-21T10:00:00.000Z" }),
    );

    // act
    await user.click(screen.getByRole("tab", { name: /^Monday 21 December/ }));

    // assert
    expect(
      screen.getByRole("tab", { name: /^Monday 21 December/ }),
    ).toHaveAccessibleName("Monday 21 December, Full Body A, today");
    for (const part of [weekSection(), screen.getByRole("tabpanel")]) {
      expect(part).not.toHaveTextContent(/check-in form day/i);
      expect(part).not.toHaveTextContent(/send your form/i);
    }
  });

  it("opens on today when today is a rest day", async () => {
    // arrange, act
    await renderProgram(
      examplePublishedPage({ now: "2026-12-15T10:00:00.000Z" }),
    );

    // assert
    expect(screen.getByRole("tab", { selected: true })).toHaveAccessibleName(
      "Tuesday 15 December, Rest, today",
    );
    const day = within(screen.getByRole("tabpanel")).getByRole("region");
    expect(day).toHaveAccessibleName("Rest");
    expect(within(day).getByText("Today")).toBeInTheDocument();
  });

  it("opens another week on its own first day after a rest day was open", async () => {
    // arrange
    const user = userEvent.setup();
    await renderProgram(
      examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
      "/?week=2&day=tue",
    );

    // act
    await user.click(screen.getByRole("button", { name: "Next week" }));

    // assert
    expect(screen.getByRole("tab", { selected: true })).toHaveAccessibleName(
      /^Friday 18 December/,
    );
    expect(window.location.search).toBe("?week=3");
  });

  it("keeps a long workout name whole for a screen reader and in the opened day", async () => {
    // arrange
    const name = "Lower body strength with extra hip work";

    // act
    await renderProgram(
      withMondaySessionNamed(
        examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
        name,
      ),
      "/?week=2&day=mon",
    );

    // assert
    const monday = screen.getByRole("tab", { selected: true });
    expect(monday).toHaveAccessibleName(`Monday 14 December, ${name}`);
    expect(within(monday).getByText(name)).toHaveClass("truncate");
    expect(
      within(screen.getByRole("tabpanel")).getByRole("heading", { name }),
    ).toBeInTheDocument();
  });

  it("moves between weeks and days and writes the choice to the address", async () => {
    // arrange
    const user = userEvent.setup();
    await renderProgram(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));
    const status = within(weekSection()).getByRole("status");

    // act
    await user.click(screen.getByRole("button", { name: "Next week" }));
    const next = window.location.search;
    await user.click(screen.getByRole("tab", { name: /^Monday 21 December/ }));
    const day = window.location.search;
    await user.click(screen.getByRole("button", { name: "Previous week" }));
    await user.click(timelineWeek(4));
    const timeline = window.location.search;
    await user.click(screen.getByRole("button", { name: "This week" }));

    // assert
    expect(next).toBe("?week=3");
    expect(day).toBe("?week=3&day=mon");
    expect(timeline).toBe("?week=4");
    expect(window.location.search).toBe("");
    expect(status).toHaveTextContent(
      "Plan week 2 of 11, Foundation block, week 2 of 4",
    );
  });

  describe("lands focus after a week change where the coach's page lands it", () => {
    it("on the arrow when the week stays on the page", async () => {
      // arrange
      const user = userEvent.setup();
      await renderProgram(
        examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
        "/?week=3",
      );
      screen.getByRole("button", { name: "Next week" }).focus();

      // act
      await user.keyboard("{Enter}");

      // assert
      expect(weekHeading()).toHaveTextContent("Plan week 4 of 11");
      expect(screen.getByRole("button", { name: "Next week" })).toHaveFocus();
    });

    it("on the week's heading when a timeline week is chosen", async () => {
      // arrange
      const user = userEvent.setup();
      await renderProgram(examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }));

      // act
      await user.click(timelineWeek(11));

      // assert
      expect(weekHeading()).toHaveTextContent("Plan week 11 of 11");
      expect(weekHeading()).toHaveFocus();
    });

    it("on the week's heading when This week is chosen", async () => {
      // arrange
      const user = userEvent.setup();
      await renderProgram(
        examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
        "/?week=11",
      );

      // act
      await user.click(screen.getByRole("button", { name: "This week" }));

      // assert
      expect(weekHeading()).toHaveTextContent("Plan week 2 of 11");
      expect(weekHeading()).toHaveFocus();
    });

    it("on the arrow when leaving an unwritten block", async () => {
      // arrange
      const user = userEvent.setup();
      await renderProgram(
        examplePublishedPage({ now: WEDNESDAY_16_DECEMBER }),
        "/?week=11",
      );

      // act
      await user.click(screen.getByRole("button", { name: "Previous week" }));

      // assert
      expect(weekHeading()).toHaveTextContent("Plan week 10 of 11");
      expect(screen.getByRole("tablist")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Previous week" }),
      ).toHaveFocus();
    });
  });
});

function withContent(
  page: PublishedProgramPage,
  content: Partial<ProgramContent>,
): PublishedProgramPage {
  return {
    ...page,
    reading: {
      ...page.reading,
      content: { ...page.reading.content, ...content },
    },
  };
}

async function renderProgram(
  page: PublishedProgramPage,
  address = "/",
  content: Partial<ProgramContent> = {},
) {
  await renderOwnProgram(ownProgramOf(withContent(page, content)), address);
}

async function renderOwnProgram(view: PublishedOwnProgram, address = "/") {
  window.history.replaceState(null, "", address);
  const router = createBrowserRouter([
    { Component: () => <ClientProgram view={view} />, path: "/" },
  ]);
  renderedRouter = router;

  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", {
    level: 2,
    name: /^Plan week \d+ of 11$/,
  });
}
