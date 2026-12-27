// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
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
  NUTRITION_LIBRARY_API_PATHS,
  swapGroupPath,
} from "~/bounded-contexts/programs/nutrition-library/public/paths";
import {
  DAIRY,
  FOODS,
  FRUIT,
  listedGroups,
  NUTS,
  openSwapGroups,
  renderNutritionPage,
  stubBrowserApisOfOverlays,
  swapGroupCells,
  type SwapGroupLibrary,
} from "~test-support/swap-groups-page";
import { matchesNarrowerThan, stubMatchMedia } from "~test-support/viewport";

const PHONE_WIDTH = 390;
const DEVICES = [
  { device: "a computer", asksIn: "group", matches: () => false },
  {
    device: "a phone",
    asksIn: "dialog",
    matches: (query: string) => matchesNarrowerThan(query, PHONE_WIDTH),
  },
] as const;
const CONFIRMATION = "Delete “Fruit”?";
const DELETE_FAILED =
  "We couldn't delete the swap group. Try again in a moment.";
const GROUP_GONE = "This swap group no longer exists.";

const server = setupServer();

let library: SwapGroupLibrary;
let sentPaths: string[];
let device: (typeof DEVICES)[number];

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  stubBrowserApisOfOverlays();
});

beforeEach(() => {
  library = { foods: FOODS, swapGroups: [DAIRY, FRUIT, NUTS] };
  sentPaths = [];
  answerDeletions(deleteFruit);
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

describe.each(DEVICES)("on $device", (shownOn) => {
  beforeEach(() => {
    device = shownOn;
    stubMatchMedia(shownOn.matches);
  });

  describe("asking to delete a swap group", () => {
    it("offers Edit, then Delete in a group's row menu", async () => {
      // arrange
      const user = await renderLibrary();
      await openSwapGroups(user);

      // act
      await user.click(rowMenuOf("Fruit"));

      // assert
      expect(
        (await screen.findAllByRole("menuitem")).map(
          (item) => item.textContent,
        ),
      ).toEqual(["Edit", "Delete"]);
    });

    it("asks first, says the foods stay, focuses Cancel and sends nothing", async () => {
      // arrange
      const user = await renderLibrary();

      // act
      const confirmation = await askToDeleteFruit(user);

      // assert
      expect(confirmation).toHaveAccessibleDescription(
        "Its foods stay in your library.",
      );
      await waitFor(() => expect(cancelIn(confirmation)).toHaveFocus());
      expect(sentPaths).toEqual([]);
    });

    it.each([
      {
        way: "Cancel",
        leave: (user: UserEvent, confirmation: HTMLElement) =>
          user.click(cancelIn(confirmation)),
      },
      { way: "Escape", leave: (user: UserEvent) => user.keyboard("{Escape}") },
    ])(
      "closes only the confirmation on $way, keeps the group and returns focus to its row menu",
      async ({ leave }) => {
        // arrange
        const user = await renderLibrary();
        const confirmation = await askToDeleteFruit(user);

        // act
        await leave(user, confirmation);

        // assert
        await waitFor(() => expect(confirmation).not.toBeInTheDocument());
        expect(listedGroups()).toContainEqual(["Fruit", "3 foods"]);
        await waitFor(() => expect(rowMenuOf("Fruit")).toHaveFocus());
        expect(sentPaths).toEqual([]);
      },
    );
  });

  describe("deleting a swap group", () => {
    it("deletes it, confirms it, keeps its foods without a group and focuses the list's title", async () => {
      // arrange
      const user = await renderLibrary();
      const confirmation = await askToDeleteFruit(user);

      // act
      await user.click(deleteIn(confirmation));

      // assert
      expect(await screen.findByText("Swap group deleted")).toBeInTheDocument();
      expect(sentPaths).toEqual([swapGroupPath(FRUIT.id)]);
      await waitFor(() => expect(confirmation).not.toBeInTheDocument());
      expect(listedGroups()).toEqual([
        ["Dairy", "1 food"],
        ["Nuts", "No foods"],
      ]);
      await waitFor(() => expect(listTitle()).toHaveFocus());

      // act
      await user.keyboard("{Escape}");

      // assert
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(swapGroupCells()).toEqual(["—", "—", "—", "Dairy", "—"]);
    });

    it("says she has no swap groups once the last one is deleted", async () => {
      // arrange
      library = { foods: FOODS, swapGroups: [FRUIT] };
      const user = await renderLibrary();
      const confirmation = await askToDeleteFruit(user);

      // act
      await user.click(deleteIn(confirmation));

      // assert
      expect(await screen.findByText("No swap groups yet")).toBeInTheDocument();
      await waitFor(() => expect(listTitle()).toHaveFocus());
    });

    it("reads Deleting… and closes nothing while the deletion is on its way", async () => {
      // arrange
      let release: () => void = () => {};
      const released = new Promise<void>((resolve) => {
        release = resolve;
      });
      answerDeletions(async () => {
        await released;

        return deleteFruit();
      });
      const user = await renderLibrary();
      const confirmation = await askToDeleteFruit(user);

      // act
      await user.click(deleteIn(confirmation));

      // assert
      const deleting = await within(confirmation).findByRole("button", {
        name: "Deleting…",
      });
      expect(deleting).toHaveAttribute("aria-disabled", "true");
      expect(deleting).toBeEnabled();
      expect(deleting).toHaveFocus();
      expect(deleting).toHaveAttribute("aria-busy", "true");

      // act
      await user.click(deleting);
      await user.keyboard("{Escape}");
      await user.click(cancelIn(confirmation));
      for (const close of screen.queryAllByRole("button", { name: "Close" })) {
        await user.click(close);
      }

      // assert
      expect(confirmation).toBeInTheDocument();

      // act
      release();

      // assert
      expect(await screen.findByText("Swap group deleted")).toBeInTheDocument();
      expect(sentPaths).toHaveLength(1);
      expect(
        await screen.findByRole("dialog", { name: "Swap groups" }),
      ).toBeInTheDocument();
    });
  });

  describe("a deletion that fails", () => {
    it.each([
      {
        failure: "a server error",
        answer: () =>
          new HttpResponse("Internal Server Error", { status: 500 }),
      },
      { failure: "a dropped connection", answer: () => HttpResponse.error() },
    ])(
      "says so in the confirmation after $failure and deletes when she confirms again",
      async ({ answer }) => {
        // arrange
        answerDeletions(answer);
        const user = await renderLibrary();
        const confirmation = await askToDeleteFruit(user);

        // act
        await user.click(deleteIn(confirmation));

        // assert
        expect(
          await within(confirmation).findByRole("alert"),
        ).toHaveTextContent(DELETE_FAILED);

        // act
        await user.click(deleteIn(confirmation));

        // assert
        expect(
          await within(confirmation).findByRole("alert"),
        ).toHaveTextContent(DELETE_FAILED);
        expect(sentPaths).toHaveLength(2);

        // act
        answerDeletions(deleteFruit);
        await user.click(deleteIn(confirmation));

        // assert
        expect(
          await screen.findByText("Swap group deleted"),
        ).toBeInTheDocument();
        expect(sentPaths).toHaveLength(3);
        expect(screen.queryByRole("alert")).toBeNull();
      },
    );

    it("asks afresh, without the old failure, after she cancels", async () => {
      // arrange
      answerDeletions(
        () => new HttpResponse("Internal Server Error", { status: 500 }),
      );
      const user = await renderLibrary();
      const confirmation = await askToDeleteFruit(user);
      await user.click(deleteIn(confirmation));
      await within(confirmation).findByRole("alert");

      // act
      await user.click(cancelIn(confirmation));
      await waitFor(() => expect(rowMenuOf("Fruit")).toHaveFocus());
      await chooseDelete(user);

      // assert
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("says a group deleted meanwhile no longer exists, and Cancel lands on the list's title without its row", async () => {
      // arrange
      answerDeletions(() => {
        forgetFruit();

        return HttpResponse.json({ status: "not-found" }, { status: 404 });
      });
      const user = await renderLibrary();
      const confirmation = await askToDeleteFruit(user);

      // act
      await user.click(deleteIn(confirmation));

      // assert
      expect(await within(confirmation).findByRole("alert")).toHaveTextContent(
        GROUP_GONE,
      );

      // act
      await user.click(cancelIn(confirmation));

      // assert
      await waitFor(() => expect(confirmation).not.toBeInTheDocument());
      expect(listedGroups()).toEqual([
        ["Dairy", "1 food"],
        ["Nuts", "No foods"],
      ]);
      await waitFor(() => expect(listTitle()).toHaveFocus());
    });
  });
});

describe("the question in the drawer", () => {
  beforeEach(() => {
    device = DEVICES[0];
    stubMatchMedia(device.matches);
  });

  it("takes the place of New swap group, without a second dialog, until she cancels", async () => {
    // arrange
    const user = await renderLibrary();

    // act
    const confirmation = await askToDeleteFruit(user);

    // assert
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(newSwapGroup()).toBeNull();

    // act
    await user.click(cancelIn(confirmation));

    // assert
    expect(newSwapGroup()).toBeInTheDocument();
  });

  it("asks about the other group when she picks Delete on it instead", async () => {
    // arrange
    const user = await renderLibrary();
    await askToDeleteFruit(user);

    // act
    await user.click(rowMenuOf("Nuts"));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));

    // assert
    const confirmation = await screen.findByRole("group", {
      name: "Delete “Nuts”?",
    });
    await waitFor(() => expect(cancelIn(confirmation)).toHaveFocus());
    expect(screen.queryByRole("group", { name: CONFIRMATION })).toBeNull();
  });

  it("is dropped when she edits a group or closes the drawer", async () => {
    // arrange
    const user = await renderLibrary();
    await askToDeleteFruit(user);

    // act
    await user.click(rowMenuOf("Fruit"));
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    // assert
    expect(newSwapGroup()).toBeInTheDocument();

    // act
    await chooseDelete(user);
    await user.click(screen.getByRole("button", { name: "Close" }));
    await openSwapGroups(user);

    // assert
    expect(newSwapGroup()).toBeInTheDocument();
    expect(sentPaths).toEqual([]);
  });
});

function forgetFruit() {
  library = {
    ...library,
    swapGroups: library.swapGroups.filter(({ id }) => id !== FRUIT.id),
  };
}

function deleteFruit(): Response {
  forgetFruit();

  return HttpResponse.json({ status: "deleted" });
}

function answerDeletions(answer: () => Response | Promise<Response>) {
  server.use(
    http.delete(
      `*${NUTRITION_LIBRARY_API_PATHS.swapGroups}/:swapGroupId`,
      ({ request }) => {
        sentPaths.push(new URL(request.url).pathname);

        return answer();
      },
    ),
  );
}

function renderLibrary() {
  return renderNutritionPage(() => library);
}

async function askToDeleteFruit(user: UserEvent): Promise<HTMLElement> {
  await openSwapGroups(user);

  return chooseDelete(user);
}

async function chooseDelete(user: UserEvent): Promise<HTMLElement> {
  await user.click(rowMenuOf("Fruit"));
  await user.click(await screen.findByRole("menuitem", { name: "Delete" }));

  return screen.findByRole(device.asksIn, { name: CONFIRMATION });
}

function rowMenuOf(name: string): HTMLElement {
  return screen.getByRole("button", { name: `Actions for ${name}` });
}

function newSwapGroup(): HTMLElement | null {
  return screen.queryByRole("button", { name: "New swap group" });
}

function listTitle(): HTMLElement {
  return screen.getByRole("heading", { name: "Swap groups" });
}

function cancelIn(confirmation: HTMLElement): HTMLElement {
  return within(confirmation).getByRole("button", { name: "Cancel" });
}

function deleteIn(confirmation: HTMLElement): HTMLElement {
  return within(confirmation).getByRole("button", { name: "Delete group" });
}
