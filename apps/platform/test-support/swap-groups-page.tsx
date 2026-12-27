import { render, screen, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import {
  createMemoryRouter,
  data,
  RouterProvider,
  type ActionFunctionArgs,
  type ClientActionFunction,
  type ClientActionFunctionArgs,
} from "react-router";
import { vi } from "vitest";

import { clientAction as swapGroupAction } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/swap-groups/swap-group";
import { clientAction as swapGroupsAction } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/swap-groups/swap-groups";
import type { FoodView } from "~/bounded-contexts/programs/nutrition-library/public/foods";
import {
  COACH_NUTRITION_PATH,
  NUTRITION_LIBRARY_API_PATHS,
} from "~/bounded-contexts/programs/nutrition-library/public/paths";
import type { SwapGroupView } from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";
import NutritionRoute, {
  shouldRevalidate,
} from "~/bounded-contexts/programs/nutrition-library/ui/coach/nutrition/nutrition-page";
import { Toaster } from "~/shared/design-system/toast";

export type SwapGroupLibrary = {
  foods: FoodView[];
  swapGroups: SwapGroupView[];
};

const FIRST_REFUSED_STATUS = 400;
const READ_DELAY_MS = 10;

export const ALMONDS = foodOf(
  "a1a1a1a1-1111-4111-8111-111111111111",
  "Almonds",
  579,
);
export const APPLE = foodOf(
  "a2a2a2a2-2222-4222-8222-222222222222",
  "Apple",
  52,
);
export const BANANA = foodOf(
  "a3a3a3a3-3333-4333-8333-333333333333",
  "Banana",
  89,
);
export const GREEK_YOGURT = foodOf(
  "a4a4a4a4-4444-4444-8444-444444444444",
  "Greek yogurt",
  73,
);
export const PEAR = foodOf("a5a5a5a5-5555-4555-8555-555555555555", "Pear", 57);

export const FOODS = [ALMONDS, APPLE, BANANA, GREEK_YOGURT, PEAR];

export const DAIRY: SwapGroupView = {
  id: "b1b1b1b1-1111-4111-8111-111111111111",
  name: "Dairy",
  foodIds: [GREEK_YOGURT.id],
};

export const FRUIT: SwapGroupView = {
  id: "b2b2b2b2-2222-4222-8222-222222222222",
  name: "Fruit",
  foodIds: [APPLE.id, BANANA.id, PEAR.id],
};

export const NUTS: SwapGroupView = {
  id: "b3b3b3b3-3333-4333-8333-333333333333",
  name: "Nuts",
  foodIds: [],
};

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
    allergens: null,
    tagIds: [],
  };
}

export function stubBrowserApisOfOverlays() {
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

export async function renderNutritionPage(
  storedLibrary: () => SwapGroupLibrary,
  entry: string = COACH_NUTRITION_PATH,
) {
  const router = createMemoryRouter(
    [
      {
        Component: NutritionRoute,
        loader: async () => {
          await aMomentOnTheWire();
          const library = storedLibrary();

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
        action: actionKeepingItsStatus(swapGroupsAction),
        path: NUTRITION_LIBRARY_API_PATHS.swapGroups,
      },
      {
        action: actionKeepingItsStatus(swapGroupAction),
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

export async function openSwapGroups(user: UserEvent): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: "Swap groups" }));

  return screen.findByRole("dialog", { name: "Swap groups" });
}

export function listedGroups(): string[][] {
  const dialog = screen.getByRole("dialog", { name: "Swap groups" });

  return within(dialog)
    .getAllByRole("listitem")
    .map((row) =>
      Array.from(row.querySelectorAll("p"), (line) => line.textContent ?? ""),
    );
}

export function swapGroupCells(): (string | undefined)[] {
  const column = screen
    .getAllByRole("columnheader")
    .findIndex((header) => header.textContent === "Swap group");
  const [, ...rows] = screen.getAllByRole("row");

  return rows.map(
    (row) => within(row).getAllByRole("cell")[column]?.textContent ?? undefined,
  );
}
