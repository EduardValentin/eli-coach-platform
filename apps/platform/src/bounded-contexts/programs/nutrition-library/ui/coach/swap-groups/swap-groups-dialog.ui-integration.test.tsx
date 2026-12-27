// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { Toaster } from "~/shared/design-system/toast";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  createMemoryRouter,
  data,
  RouterProvider,
  type ActionFunctionArgs,
  type ClientActionFunction,
  type ClientActionFunctionArgs,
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

import { clientAction as editSwapGroup } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/swap-groups/swap-group";
import { clientAction as createSwapGroup } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/swap-groups/swap-groups";
import type { FoodView } from "~/bounded-contexts/programs/nutrition-library/public/foods";
import {
  COACH_NUTRITION_PATH,
  COACH_RECIPES_PATH,
  NUTRITION_LIBRARY_API_PATHS,
  swapGroupPath,
} from "~/bounded-contexts/programs/nutrition-library/public/paths";
import type {
  SwapGroupRequest,
  SwapGroupView,
} from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";
import NutritionRoute, {
  shouldRevalidate,
} from "~/bounded-contexts/programs/nutrition-library/ui/coach/nutrition/nutrition-page";
import { matchesNarrowerThan, stubMatchMedia } from "~test-support/viewport";

type Library = { foods: FoodView[]; swapGroups: SwapGroupView[] };

type SentSave = { method: string; path: string; body: SwapGroupRequest };

type Answer = () => Response | Promise<Response>;

const PHONE_WIDTH = 390;
const FIRST_REFUSED_STATUS = 400;
const READ_DELAY_MS = 10;

const ALMONDS = foodOf("a1a1a1a1-1111-4111-8111-111111111111", "Almonds", 579);
const APPLE = foodOf("a2a2a2a2-2222-4222-8222-222222222222", "Apple", 52);
const BANANA = foodOf("a3a3a3a3-3333-4333-8333-333333333333", "Banana", 89);
const GREEK_YOGURT = foodOf(
  "a4a4a4a4-4444-4444-8444-444444444444",
  "Greek yogurt",
  73,
);
const PEAR = foodOf("a5a5a5a5-5555-4555-8555-555555555555", "Pear", 57);

const FOODS = [ALMONDS, APPLE, BANANA, GREEK_YOGURT, PEAR];

const DAIRY: SwapGroupView = {
  id: "b1b1b1b1-1111-4111-8111-111111111111",
  name: "Dairy",
  foodIds: [GREEK_YOGURT.id],
};

const FRUIT: SwapGroupView = {
  id: "b2b2b2b2-2222-4222-8222-222222222222",
  name: "Fruit",
  foodIds: [APPLE.id, BANANA.id, PEAR.id],
};

const NUTS: SwapGroupView = {
  id: "b3b3b3b3-3333-4333-8333-333333333333",
  name: "Nuts",
  foodIds: [],
};

const NEW_GROUP_ID = "b4b4b4b4-4444-4444-8444-444444444444";

const NAME_MISSING = "Give the group a name";
const NAME_TOO_LONG = "Keep the name to 80 characters";
const NAME_TAKEN = "A swap group with this name already exists";
const FOOD_GONE =
  "A food you chose is no longer in your library. Check your foods and save again.";
const SAVE_FAILED = "We couldn't save the swap group. Try again in a moment.";
const GROUP_GONE = "This swap group no longer exists.";
const NO_MATCH = "No foods match your search";

const server = setupServer();

let library: Library;
let sent: SentSave[];

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => {};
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
  stubMatchMedia(() => false);
  library = { foods: FOODS, swapGroups: [DAIRY, FRUIT, NUTS] };
  sent = [];
  answerSaves((save) => {
    const swapGroupId = save.path.split("/").at(-1) ?? "";
    const saved =
      save.method === "POST"
        ? { id: NEW_GROUP_ID, ...save.body }
        : { id: swapGroupId, ...save.body };
    store(saved);

    return HttpResponse.json({ status: "saved", swapGroupId: saved.id });
  });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

describe("the Foods tab's swap groups", () => {
  it("offers Swap groups before New food on the Foods tab", async () => {
    // arrange, act
    await renderLibrary();

    // assert
    const swapGroups = screen.getByRole("button", { name: "Swap groups" });
    const newFood = screen.getByRole("link", { name: "New food" });
    expect(
      swapGroups.compareDocumentPosition(newFood) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("offers no swap groups on the Recipes tab", async () => {
    // arrange, act
    await renderLibrary(COACH_RECIPES_PATH);

    // assert
    expect(screen.getByRole("link", { name: "New recipe" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Swap groups" })).toBeNull();
  });

  it("lists her groups A to Z with the number of foods in each, with focus on the title", async () => {
    // arrange
    const user = await renderLibrary();

    // act
    await openSwapGroups(user);

    // assert
    expect(listedGroups()).toEqual([
      ["Dairy", "1 food"],
      ["Fruit", "3 foods"],
      ["Nuts", "No foods"],
    ]);
    expect(screen.getByRole("heading", { name: "Swap groups" })).toHaveFocus();
    expect(
      screen.getByRole("button", { name: "New swap group" }),
    ).toBeEnabled();
  });

  it("says she has no swap groups yet and still offers a new one", async () => {
    // arrange
    library = { foods: FOODS, swapGroups: [] };
    const user = await renderLibrary();

    // act
    const dialog = await openSwapGroups(user);

    // assert
    expect(within(dialog).getByText("No swap groups yet")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Foods in a swap group can replace each other."),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole("list")).toBeNull();
    expect(
      within(dialog).getByRole("button", { name: "New swap group" }),
    ).toBeEnabled();
  });

  it("holds nothing but Edit in a group's row menu", async () => {
    // arrange
    const user = await renderLibrary();
    await openSwapGroups(user);

    // act
    await user.click(screen.getByRole("button", { name: "Actions for Fruit" }));

    // assert
    expect(
      (await screen.findAllByRole("menuitem")).map((item) => item.textContent),
    ).toEqual(["Edit"]);
  });

  it("returns focus to Swap groups when the list is closed", async () => {
    // arrange
    const user = await renderLibrary();
    await openSwapGroups(user);

    // act
    await user.keyboard("{Escape}");

    // assert
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Swap groups" })).toHaveFocus();
  });

  it("closes from the sheet's own Close on a phone", async () => {
    // arrange
    stubMatchMedia((query) => matchesNarrowerThan(query, PHONE_WIDTH));
    const user = await renderLibrary();
    await openSwapGroups(user);

    // act
    await user.click(screen.getByRole("button", { name: "Close" }));

    // assert
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Swap groups" })).toHaveFocus();
  });
});

describe("a new swap group", () => {
  it("opens empty with focus on Group name and every food unticked in the library's order", async () => {
    // arrange
    const user = await renderLibrary();

    // act
    await openNewGroup(user);

    // assert
    expect(groupName()).toHaveValue("");
    expect(groupName()).toHaveFocus();
    expect(findAFood()).toHaveAttribute("placeholder", "Find a food");
    expect(
      screen.getByRole("heading", { level: 3, name: "Foods" }),
    ).toBeInTheDocument();
    expect(listedFoods()).toEqual([
      "Almonds579 kcal / 100 g",
      "AppleIn “Fruit”52 kcal / 100 g",
      "BananaIn “Fruit”89 kcal / 100 g",
      "Greek yogurtIn “Dairy”73 kcal / 100 g",
      "PearIn “Fruit”57 kcal / 100 g",
    ]);
    expect(tickedFoods()).toEqual([]);
    expect(screen.getByRole("button", { name: "Save group" })).toBeEnabled();
  });

  it("names each checkbox by its food alone and describes it by its calories", async () => {
    // arrange
    library = { foods: FOODS, swapGroups: [] };
    const user = await renderLibrary();

    // act
    await openNewGroup(user);

    // assert
    expect(foodBox("Apple")).toHaveAccessibleDescription("52 kcal / 100 g");
    expect(foodBox("Almonds")).toHaveAccessibleDescription("579 kcal / 100 g");
  });

  it("ticks and unticks a food from anywhere on its row", async () => {
    // arrange
    const user = await renderLibrary();
    const dialog = await openNewGroup(user);

    // act
    await user.click(within(dialog).getByText("579 kcal / 100 g"));

    // assert
    expect(foodBox("Almonds")).toBeChecked();

    // act
    await user.click(within(dialog).getByText("Almonds"));

    // assert
    expect(foodBox("Almonds")).not.toBeChecked();
  });

  it("creates the group, confirms it, lists it with its count and shows it in the foods table", async () => {
    // arrange
    library = { foods: FOODS, swapGroups: [DAIRY, NUTS] };
    const user = await renderLibrary();
    await openNewGroup(user);
    await enterName(user, "  Fruit ");
    await user.click(foodBox("Pear"));
    await user.click(foodBox("Apple"));

    // act
    await user.click(screen.getByRole("button", { name: "Save group" }));

    // assert
    expect(await screen.findByText("Swap group created")).toBeInTheDocument();
    expect(sent).toEqual([
      {
        method: "POST",
        path: NUTRITION_LIBRARY_API_PATHS.swapGroups,
        body: { name: "Fruit", foodIds: [APPLE.id, PEAR.id] },
      },
    ]);
    expect(
      screen.getByRole("dialog", { name: "Swap groups" }),
    ).toBeInTheDocument();
    expect(listedGroups()).toEqual([
      ["Dairy", "1 food"],
      ["Fruit", "2 foods"],
      ["Nuts", "No foods"],
    ]);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Actions for Fruit" }),
      ).toHaveFocus(),
    );

    // act
    await user.keyboard("{Escape}");

    // assert
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(swapGroupCells()).toEqual(["—", "Fruit", "—", "Dairy", "Fruit"]);
  });

  it("saves a group with one food", async () => {
    // arrange
    const user = await renderLibrary();
    await openNewGroup(user);
    await enterName(user, "Seeds");
    await user.click(foodBox("Almonds"));

    // act
    await user.click(screen.getByRole("button", { name: "Save group" }));

    // assert
    expect(await screen.findByText("Swap group created")).toBeInTheDocument();
    expect(sent.map(({ body }) => body)).toEqual([
      { name: "Seeds", foodIds: [ALMONDS.id] },
    ]);
    expect(listedGroups()).toContainEqual(["Seeds", "1 food"]);
  });

  it("says the library has no foods, offers no search and still saves the group", async () => {
    // arrange
    library = { foods: [], swapGroups: [] };
    const user = await renderLibrary();
    const dialog = await openNewGroup(user);

    // assert
    expect(within(dialog).getByText("No foods yet")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Foods you add appear here."),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole("searchbox")).toBeNull();
    expect(within(dialog).queryByRole("checkbox")).toBeNull();

    // act
    await enterName(user, "Fruit");
    await user.click(screen.getByRole("button", { name: "Save group" }));

    // assert
    expect(await screen.findByText("Swap group created")).toBeInTheDocument();
    expect(sent.map(({ body }) => body)).toEqual([
      { name: "Fruit", foodIds: [] },
    ]);
    expect(listedGroups()).toEqual([["Fruit", "No foods"]]);
  });

  it("returns to the list with nothing sent on Cancel, with focus on New swap group, and starts fresh next time", async () => {
    // arrange
    const user = await renderLibrary();
    await openNewGroup(user);
    await enterName(user, "Snacks");
    await user.click(foodBox("Almonds"));
    await user.type(findAFood(), "alm");

    // act
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // assert
    expect(
      await screen.findByRole("dialog", { name: "Swap groups" }),
    ).toBeInTheDocument();
    expect(sent).toEqual([]);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "New swap group" }),
      ).toHaveFocus(),
    );

    // act
    await user.click(screen.getByRole("button", { name: "New swap group" }));

    // assert
    expect(groupName()).toHaveValue("");
    expect(findAFood()).toHaveValue("");
    expect(tickedFoods()).toEqual([]);
    expect(listedFoods()).toHaveLength(FOODS.length);
  });

  it("closes the whole dialog from the form, returns focus to Swap groups and opens on the list again", async () => {
    // arrange
    const user = await renderLibrary();
    await openNewGroup(user);
    await enterName(user, "Snacks");

    // act
    await user.click(screen.getByRole("button", { name: "Close" }));

    // assert
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Swap groups" })).toHaveFocus();
    expect(sent).toEqual([]);

    // act
    await user.click(screen.getByRole("button", { name: "Swap groups" }));

    // assert
    expect(
      await screen.findByRole("dialog", { name: "Swap groups" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Swap groups" })).toHaveFocus();
  });
});

describe("editing a swap group", () => {
  it("opens with its name and foods, its own foods first and the rest after, each A to Z, with focus on the title", async () => {
    // arrange
    const user = await renderLibrary();

    // act
    await openEditing(user, "Fruit");

    // assert
    expect(groupName()).toHaveValue("Fruit");
    expect(listedFoods()).toEqual([
      "Apple52 kcal / 100 g",
      "Banana89 kcal / 100 g",
      "Pear57 kcal / 100 g",
      "Almonds579 kcal / 100 g",
      "Greek yogurtIn “Dairy”73 kcal / 100 g",
    ]);
    expect(tickedFoods()).toEqual(["Apple", "Banana", "Pear"]);
    expect(
      screen.getByRole("heading", { name: "Edit swap group" }),
    ).toHaveFocus();
  });

  it("keeps every food in its place when she ticks and unticks", async () => {
    // arrange
    const user = await renderLibrary();
    await openEditing(user, "Fruit");
    const opened = listedFoods();

    // act
    await user.click(foodBox("Almonds"));
    await user.click(foodBox("Apple"));

    // assert
    expect(tickedFoods()).toEqual(["Almonds", "Banana", "Pear"]);
    expect(listedFoods()).toEqual(opened);
  });

  it("says nothing about a group under the foods of the group she is editing", async () => {
    // arrange
    const user = await renderLibrary();

    // act
    await openEditing(user, "Dairy");

    // assert
    expect(foodBox("Greek yogurt")).toHaveAccessibleDescription(
      "73 kcal / 100 g",
    );
    expect(foodBox("Apple")).toHaveAccessibleDescription(
      "52 kcal / 100 g In “Fruit”",
    );
  });

  it("saves the whole group under a name that differs only in case, confirms it and returns focus to its row", async () => {
    // arrange
    const user = await renderLibrary();
    await openEditing(user, "Fruit");
    await enterName(user, "FRUIT");
    await user.click(foodBox("Banana"));
    await user.click(foodBox("Almonds"));

    // act
    await user.click(screen.getByRole("button", { name: "Save group" }));

    // assert
    expect(await screen.findByText("Swap group updated")).toBeInTheDocument();
    expect(sent).toEqual([
      {
        method: "PUT",
        path: swapGroupPath(FRUIT.id),
        body: { name: "FRUIT", foodIds: [ALMONDS.id, APPLE.id, PEAR.id] },
      },
    ]);
    expect(listedGroups()).toEqual([
      ["Dairy", "1 food"],
      ["FRUIT", "3 foods"],
      ["Nuts", "No foods"],
    ]);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Actions for FRUIT" }),
      ).toHaveFocus(),
    );
  });

  it("returns to the list with nothing sent on Cancel, with focus on the group's row menu", async () => {
    // arrange
    const user = await renderLibrary();
    await openEditing(user, "Nuts");
    await enterName(user, "Seeds");
    await user.click(foodBox("Almonds"));

    // act
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // assert
    expect(
      await screen.findByRole("dialog", { name: "Swap groups" }),
    ).toBeInTheDocument();
    expect(sent).toEqual([]);
    expect(listedGroups()).toContainEqual(["Nuts", "No foods"]);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Actions for Nuts" }),
      ).toHaveFocus(),
    );

    // act
    await user.click(screen.getByRole("button", { name: "Actions for Nuts" }));
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));

    // assert
    expect(groupName()).toHaveValue("Nuts");
    expect(tickedFoods()).toEqual([]);
  });
});

describe("finding a food", () => {
  it("keeps the foods whose name holds what she typed, whatever its case or the spaces around it", async () => {
    // arrange
    const user = await renderLibrary();
    await openNewGroup(user);

    // act
    await user.type(findAFood(), " APP ");

    // assert
    expect(listedFoods()).toEqual(["AppleIn “Fruit”52 kcal / 100 g"]);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("saves a food she ticked and then hid with another search", async () => {
    // arrange
    const user = await renderLibrary();
    await openNewGroup(user);
    await enterName(user, "Snacks");
    await user.type(findAFood(), "alm");
    await user.click(foodBox("Almonds"));
    await user.clear(findAFood());
    await user.type(findAFood(), "pea");
    await user.click(foodBox("Pear"));
    expect(screen.queryByRole("checkbox", { name: "Almonds" })).toBeNull();

    // act
    await user.click(screen.getByRole("button", { name: "Save group" }));

    // assert
    expect(await screen.findByText("Swap group created")).toBeInTheDocument();
    expect(sent.map(({ body }) => body)).toEqual([
      { name: "Snacks", foodIds: [ALMONDS.id, PEAR.id] },
    ]);
  });

  it("says in a status that no foods match, and lists them again once the search is cleared", async () => {
    // arrange
    const user = await renderLibrary();
    await openNewGroup(user);
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();

    // act
    await user.type(findAFood(), "quinoa");

    // assert
    expect(screen.getByRole("status")).toBe(status);
    expect(status).toHaveTextContent(NO_MATCH);
    expect(screen.queryByRole("checkbox")).toBeNull();

    // act
    await user.clear(findAFood());

    // assert
    expect(status).toBeEmptyDOMElement();
    expect(listedFoods()).toHaveLength(FOODS.length);
  });

  it("sends and reports nothing when she presses Enter in the search", async () => {
    // arrange
    const user = await renderLibrary();
    await openNewGroup(user);

    // act
    await user.type(findAFood(), "app{Enter}");

    // assert
    expect(sent).toEqual([]);
    expect(screen.queryByText(NAME_MISSING)).toBeNull();
    expect(findAFood()).toHaveFocus();
  });
});

describe("a food that is in another swap group", () => {
  it("says which group it is in, says it moves once ticked, and says where it is again once unticked", async () => {
    // arrange
    const user = await renderLibrary();
    await openNewGroup(user);

    // assert
    expect(foodBox("Greek yogurt")).toHaveAccessibleDescription(
      "73 kcal / 100 g In “Dairy”",
    );

    // act
    await user.click(foodBox("Greek yogurt"));

    // assert
    expect(foodBox("Greek yogurt")).toHaveAccessibleDescription(
      "73 kcal / 100 g Moves here from “Dairy” when you save",
    );
    expect(screen.queryByText("In “Dairy”")).toBeNull();

    // act
    await user.click(foodBox("Greek yogurt"));

    // assert
    expect(foodBox("Greek yogurt")).toHaveAccessibleDescription(
      "73 kcal / 100 g In “Dairy”",
    );
    expect(
      screen.queryByText("Moves here from “Dairy” when you save"),
    ).toBeNull();
  });

  it("leaves the group it moved from with one food less, down to none", async () => {
    // arrange
    const user = await renderLibrary();
    await openNewGroup(user);
    await enterName(user, "Snacks");
    await user.click(foodBox("Greek yogurt"));
    await user.click(foodBox("Banana"));

    // act
    await user.click(screen.getByRole("button", { name: "Save group" }));

    // assert
    expect(await screen.findByText("Swap group created")).toBeInTheDocument();
    expect(listedGroups()).toEqual([
      ["Dairy", "No foods"],
      ["Fruit", "2 foods"],
      ["Nuts", "No foods"],
      ["Snacks", "2 foods"],
    ]);
  });
});

describe("a name that cannot be saved", () => {
  it.each([
    { situation: "an empty name", entered: "   ", problem: NAME_MISSING },
    {
      situation: "a name of 81 characters",
      entered: "n".repeat(81),
      problem: NAME_TOO_LONG,
    },
    {
      situation: "the name of another group, whatever its case and spaces",
      entered: "  FRUIT ",
      problem: NAME_TAKEN,
    },
  ])(
    "explains $situation at the field with focus there, sends nothing and keeps her entries",
    async ({ entered, problem }) => {
      // arrange
      const user = await renderLibrary();
      await openNewGroup(user);
      await enterName(user, entered);
      await user.click(foodBox("Almonds"));

      // act
      await user.click(screen.getByRole("button", { name: "Save group" }));

      // assert
      expect(groupName()).toHaveAccessibleDescription(problem);
      expect(groupName()).toBeInvalid();
      expect(groupName()).toHaveFocus();
      expect(groupName()).toHaveValue(entered);
      expect(tickedFoods()).toEqual(["Almonds"]);
      expect(sent).toEqual([]);
      expect(screen.getByRole("button", { name: "Save group" })).toBeEnabled();
    },
  );

  it("accepts a name of 80 characters", async () => {
    // arrange
    const user = await renderLibrary();
    await openNewGroup(user);
    await enterName(user, "n".repeat(80));

    // act
    await user.click(screen.getByRole("button", { name: "Save group" }));

    // assert
    expect(await screen.findByText("Swap group created")).toBeInTheDocument();
    expect(sent).toHaveLength(1);
  });

  it("clears the problem once she corrects the name", async () => {
    // arrange
    const user = await renderLibrary();
    await openNewGroup(user);
    await enterName(user, "Fruit");
    await user.click(screen.getByRole("button", { name: "Save group" }));
    expect(groupName()).toHaveAccessibleDescription(NAME_TAKEN);

    // act
    await enterName(user, "Fruits");

    // assert
    expect(groupName()).toBeValid();
    expect(screen.queryByText(NAME_TAKEN)).toBeNull();
  });

  it("explains a name taken while she filled the form the same way, and clears it once she corrects the name", async () => {
    // arrange
    answerSaves(() =>
      HttpResponse.json({ problems: { name: "taken" } }, { status: 422 }),
    );
    const user = await renderLibrary();
    await openNewGroup(user);
    await enterName(user, "Seeds");
    await user.click(foodBox("Almonds"));

    // act
    await user.click(screen.getByRole("button", { name: "Save group" }));

    // assert
    expect(await screen.findByText(NAME_TAKEN)).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(groupName()).toHaveAccessibleDescription(NAME_TAKEN);
    expect(groupName()).toHaveFocus();
    expect(groupName()).toHaveValue("Seeds");
    expect(tickedFoods()).toEqual(["Almonds"]);
    expect(screen.getByRole("button", { name: "Save group" })).toBeEnabled();

    // act
    await enterName(user, "Seeds and nuts");

    // assert
    expect(groupName()).toBeValid();
    expect(screen.queryByText(NAME_TAKEN)).toBeNull();
  });
});

describe("a chosen food that is no longer in her library", () => {
  it("says so at the foods with focus on their heading, lists her foods again without it and keeps her name and other choices", async () => {
    // arrange
    answerSaves(() => {
      library = {
        ...library,
        foods: FOODS.filter(({ id }) => id !== BANANA.id),
      };

      return HttpResponse.json(
        { problems: { foodIds: "unknown" } },
        { status: 422 },
      );
    });
    const user = await renderLibrary();
    await openNewGroup(user);
    await enterName(user, "Snacks");
    await user.click(foodBox("Almonds"));
    await user.click(foodBox("Banana"));

    // act
    await user.click(screen.getByRole("button", { name: "Save group" }));

    // assert
    expect(await screen.findByText(FOOD_GONE)).toBeInTheDocument();
    const foods = screen.getByRole("heading", { level: 3, name: "Foods" });
    expect(foods).toHaveAccessibleDescription(FOOD_GONE);
    expect(foods).toHaveFocus();
    await waitFor(() =>
      expect(screen.queryByRole("checkbox", { name: "Banana" })).toBeNull(),
    );
    expect(groupName()).toHaveValue("Snacks");
    expect(tickedFoods()).toEqual(["Almonds"]);
  });

  it("drops the message at her next change to the foods and saves what is left", async () => {
    // arrange
    answerSaves(() => {
      library = {
        ...library,
        foods: FOODS.filter(({ id }) => id !== BANANA.id),
      };

      return HttpResponse.json(
        { problems: { foodIds: "unknown" } },
        { status: 422 },
      );
    });
    const user = await renderLibrary();
    await openNewGroup(user);
    await enterName(user, "Snacks");
    await user.click(foodBox("Almonds"));
    await user.click(foodBox("Banana"));
    await user.click(screen.getByRole("button", { name: "Save group" }));
    await screen.findByText(FOOD_GONE);
    await waitFor(() =>
      expect(screen.queryByRole("checkbox", { name: "Banana" })).toBeNull(),
    );
    answerSaves(() =>
      HttpResponse.json({ status: "saved", swapGroupId: NEW_GROUP_ID }),
    );

    // act
    await user.click(foodBox("Pear"));

    // assert
    expect(screen.queryByText(FOOD_GONE)).toBeNull();
    expect(
      screen.getByRole("heading", { level: 3, name: "Foods" }),
    ).not.toHaveAccessibleDescription();

    // act
    await user.click(screen.getByRole("button", { name: "Save group" }));

    // assert
    expect(await screen.findByText("Swap group created")).toBeInTheDocument();
    expect(sent.map(({ body }) => body)).toEqual([
      { name: "Snacks", foodIds: [ALMONDS.id, BANANA.id] },
      { name: "Snacks", foodIds: [ALMONDS.id, PEAR.id] },
    ]);
  });
});

describe("a save that fails", () => {
  it.each([
    {
      situation: "the server could not make",
      answer: () => new HttpResponse("Internal Server Error", { status: 500 }),
    },
    {
      situation: "never reached the server",
      answer: () => HttpResponse.error(),
    },
  ])(
    "words a save that $situation as a failure beside the buttons and keeps her entries",
    async ({ answer }) => {
      // arrange
      answerSaves(answer);
      const user = await renderLibrary();
      await openNewGroup(user);
      await enterName(user, "Snacks");
      await user.click(foodBox("Almonds"));

      // act
      await user.click(screen.getByRole("button", { name: "Save group" }));

      // assert
      expect(await screen.findByRole("alert")).toHaveTextContent(SAVE_FAILED);
      expect(
        screen.getByRole("dialog", { name: "New swap group" }),
      ).toBeInTheDocument();
      expect(groupName()).toHaveValue("Snacks");
      expect(tickedFoods()).toEqual(["Almonds"]);
      expect(screen.getByRole("button", { name: "Save group" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    },
  );

  it("drops the failure while she saves again", async () => {
    // arrange
    answerSaves(
      () => new HttpResponse("Internal Server Error", { status: 500 }),
    );
    const user = await renderLibrary();
    await openNewGroup(user);
    await enterName(user, "Snacks");
    await user.click(screen.getByRole("button", { name: "Save group" }));
    await screen.findByText(SAVE_FAILED);
    const answered = answerSavesOnceReleased(
      () => new HttpResponse("Internal Server Error", { status: 500 }),
    );

    // act
    await user.click(screen.getByRole("button", { name: "Save group" }));

    // assert
    expect(
      await screen.findByRole("button", { name: "Saving…" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(SAVE_FAILED)).toBeNull();

    // act
    answered.release();

    // assert
    expect(await screen.findByText(SAVE_FAILED)).toBeInTheDocument();
    expect(sent).toHaveLength(2);
  });

  it("says a group deleted meanwhile no longer exists, keeps her entries, and Cancel lands on the list's title", async () => {
    // arrange
    answerSaves(() => {
      library = {
        ...library,
        swapGroups: library.swapGroups.filter(({ id }) => id !== FRUIT.id),
      };

      return HttpResponse.json({ status: "not-found" }, { status: 404 });
    });
    const user = await renderLibrary();
    await openEditing(user, "Fruit");
    await enterName(user, "Fresh fruit");
    await user.click(foodBox("Almonds"));

    // act
    await user.click(screen.getByRole("button", { name: "Save group" }));

    // assert
    expect(await screen.findByRole("alert")).toHaveTextContent(GROUP_GONE);
    expect(groupName()).toHaveValue("Fresh fruit");
    expect(tickedFoods()).toEqual(["Almonds", "Apple", "Banana", "Pear"]);

    // act
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // assert
    expect(
      await screen.findByRole("dialog", { name: "Swap groups" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(listedGroups()).toEqual([
        ["Dairy", "1 food"],
        ["Nuts", "No foods"],
      ]),
    );
    expect(screen.getByRole("heading", { name: "Swap groups" })).toHaveFocus();
  });
});

describe("a save that is on its way", () => {
  it("reads Saving…, takes no second press or change, and cannot be dismissed", async () => {
    // arrange
    const answered = answerSavesOnceReleased(() => {
      store({ id: NEW_GROUP_ID, name: "Snacks", foodIds: [ALMONDS.id] });

      return HttpResponse.json({ status: "saved", swapGroupId: NEW_GROUP_ID });
    });
    const user = await renderLibrary();
    await openNewGroup(user);
    await enterName(user, "Snacks");
    await user.click(foodBox("Almonds"));

    // act
    await user.click(screen.getByRole("button", { name: "Save group" }));

    // assert
    const saving = await screen.findByRole("button", { name: "Saving…" });
    expect(saving).toHaveAttribute("aria-busy", "true");
    expect(saving).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(groupName()).toHaveAttribute("readonly");
    expect(findAFood()).toHaveAttribute("readonly");
    expect(foodBox("Pear")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();

    // act
    await user.click(saving);
    await user.keyboard("{Escape}");

    // assert
    expect(
      screen.getByRole("dialog", { name: "New swap group" }),
    ).toBeInTheDocument();

    // act
    answered.release();

    // assert
    expect(await screen.findByText("Swap group created")).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(listedGroups()).toContainEqual(["Snacks", "1 food"]);
  });
});

function foodOf(id: string, name: string, kcal: number): FoodView {
  return {
    id,
    name,
    category: "carb",
    icon: "other",
    kcal,
    protein: 0,
    carb: 0,
    fat: 0,
    defaultPortionGrams: 100,
    tagIds: [],
  };
}

// The stored groups as the server keeps them: a food is in one group, and the
// groups are listed by name.
function store(saved: SwapGroupView) {
  const others = library.swapGroups
    .filter(({ id }) => id !== saved.id)
    .map((group) => ({
      ...group,
      foodIds: group.foodIds.filter(
        (foodId) => !saved.foodIds.includes(foodId),
      ),
    }));

  library = {
    ...library,
    swapGroups: [...others, saved].sort((one, other) =>
      one.name.localeCompare(other.name),
    ),
  };
}

function answerSaves(answer: (save: SentSave) => Response | Promise<Response>) {
  const record = async ({ request }: { request: Request }) => {
    const save = {
      method: request.method,
      path: new URL(request.url).pathname,
      body: (await request.json()) as SwapGroupRequest,
    };
    sent.push(save);

    return answer(save);
  };

  server.use(
    http.post(`*${NUTRITION_LIBRARY_API_PATHS.swapGroups}`, record),
    http.put(`*${NUTRITION_LIBRARY_API_PATHS.swapGroups}/:swapGroupId`, record),
  );
}

function answerSavesOnceReleased(answer: Answer) {
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  answerSaves(async () => {
    await released;

    return answer();
  });

  return { release };
}

// Single fetch hands the router each answer with its HTTP status, and a status
// of 400 or more is what keeps the router from reloading the page by itself.
function actionKeepingItsStatus(clientAction: ClientActionFunction) {
  return async (args: ActionFunctionArgs) => {
    let status = 200;
    const answer: unknown = await clientAction({
      ...args,
      serverAction: (async () => {
        const response = await fetch(args.request);
        const isJson =
          response.headers.get("Content-Type")?.includes("application/json") ??
          false;
        status = response.status;

        if (status >= FIRST_REFUSED_STATUS && !isJson) throw response;

        return response.json();
      }) as ClientActionFunctionArgs["serverAction"],
    });

    return answer instanceof Response ? answer : data(answer, status);
  };
}

// The page's data takes a moment to arrive, so a save is seen answered before
// the page is read again.
function aMomentOnTheWire(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, READ_DELAY_MS));
}

async function renderLibrary(entry: string = COACH_NUTRITION_PATH) {
  const router = createMemoryRouter(
    [
      {
        Component: NutritionRoute,
        loader: async () => {
          await aMomentOnTheWire();

          return {
            foods: [...library.foods],
            tags: [],
            recipes: [],
            swapGroups: [...library.swapGroups],
          };
        },
        path: COACH_NUTRITION_PATH,
        shouldRevalidate,
      },
      {
        action: actionKeepingItsStatus(createSwapGroup),
        path: NUTRITION_LIBRARY_API_PATHS.swapGroups,
      },
      {
        action: actionKeepingItsStatus(editSwapGroup),
        path: NUTRITION_LIBRARY_API_PATHS.swapGroup,
      },
    ],
    { initialEntries: [entry] },
  );

  render(
    <MotionConfig reducedMotion="always">
      <RouterProvider router={router} />
      <Toaster />
    </MotionConfig>,
  );
  await screen.findByRole("heading", { level: 1, name: "Nutrition" });

  return userEvent.setup();
}

async function openSwapGroups(user: UserEvent): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: "Swap groups" }));

  return screen.findByRole("dialog", { name: "Swap groups" });
}

async function openNewGroup(user: UserEvent): Promise<HTMLElement> {
  await openSwapGroups(user);
  await user.click(screen.getByRole("button", { name: "New swap group" }));

  return screen.findByRole("dialog", { name: "New swap group" });
}

async function openEditing(
  user: UserEvent,
  name: string,
): Promise<HTMLElement> {
  await openSwapGroups(user);
  await user.click(screen.getByRole("button", { name: `Actions for ${name}` }));
  await user.click(await screen.findByRole("menuitem", { name: "Edit" }));

  return screen.findByRole("dialog", { name: "Edit swap group" });
}

async function enterName(user: UserEvent, text: string) {
  await user.clear(groupName());
  await user.click(groupName());
  await user.paste(text);
}

function groupName(): HTMLElement {
  return screen.getByRole("textbox", { name: "Group name" });
}

function findAFood(): HTMLElement {
  return screen.getByRole("searchbox", { name: "Find a food" });
}

function foodBox(name: string): HTMLElement {
  return screen.getByRole("checkbox", { name });
}

function foodRows(): HTMLElement[] {
  const foods = screen.queryByRole("list", { name: "Foods" });

  return foods ? within(foods).getAllByRole("listitem") : [];
}

function listedFoods(): string[] {
  return foodRows().map((row) => row.textContent ?? "");
}

function tickedFoods(): string[] {
  return FOODS.map(({ name }) => name).filter(
    (name) => screen.queryByRole("checkbox", { checked: true, name }) !== null,
  );
}

function listedGroups(): string[][] {
  const dialog = screen.getByRole("dialog", { name: "Swap groups" });

  return within(dialog)
    .getAllByRole("listitem")
    .map((row) =>
      Array.from(row.querySelectorAll("p"), (line) => line.textContent ?? ""),
    );
}

function swapGroupCells(): (string | undefined)[] {
  const column = screen
    .getAllByRole("columnheader")
    .findIndex((header) => header.textContent === "Swap group");
  const [, ...rows] = screen.getAllByRole("row");

  return rows.map(
    (row) => within(row).getAllByRole("cell")[column]?.textContent ?? undefined,
  );
}
