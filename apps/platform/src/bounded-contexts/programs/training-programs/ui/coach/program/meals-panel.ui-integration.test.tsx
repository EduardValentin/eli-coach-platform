// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  FilledMeal,
  Meal,
  MealPlan,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { SidePanelPresentation } from "~/bounded-contexts/programs/training-programs/ui/shared/side-panel/side-panel-frame";
import { stubBrowserApis } from "~test-support/program-session-harness";

import { EditorAnnouncerProvider } from "./editor-announcer";
import { MealsPanel } from "./meals-panel";

const FOUR_MEALS: Meal[] = [
  { id: "meal-1", name: "Breakfast", time: "08:00" },
  { id: "meal-2", name: "Lunch", time: "12:30" },
  { id: "meal-3", name: "Snack", time: "16:00" },
  { id: "meal-4", name: "Dinner", time: "19:30" },
];

function filledWithBanana(day: Weekday, mealId: string): FilledMeal {
  return {
    day,
    mealId,
    items: [
      {
        id: `banana-${day}-${mealId}`,
        kind: "food",
        foodId: "banana",
        name: "Banana",
        icon: "fruit",
        grams: 120,
        per100g: { kcal: 89, protein: 1, carb: 23, fat: 0 },
      },
    ],
  };
}

const DINNER_ON_MONDAY = filledWithBanana("mon", "meal-4");
const LUNCH_ON_THREE_DAYS: FilledMeal[] = [
  filledWithBanana("mon", "meal-2"),
  filledWithBanana("wed", "meal-2"),
  filledWithBanana("fri", "meal-2"),
  DINNER_ON_MONDAY,
];

type PanelStart = {
  meals?: Meal[];
  filledMeals?: FilledMeal[];
  presentation?: SidePanelPresentation;
  changeNews?: string[];
};

function renderPanel({
  meals = FOUR_MEALS,
  filledMeals,
  presentation = "pane",
  changeNews = [],
}: PanelStart = {}) {
  const saved = vi.fn<(plan: MealPlan) => void>();
  const onClose = vi.fn();

  function HeldPanel() {
    const [mealPlan, setMealPlan] = useState<MealPlan>({
      meals,
      filledMeals,
    });
    const [open, setOpen] = useState(true);
    if (!open) return null;

    return (
      <MealsPanel
        changeNewsOf={() => changeNews}
        mealPlan={mealPlan}
        onChange={(update) => {
          const next = update(mealPlan);
          saved(next);
          setMealPlan(next);
        }}
        onClose={() => {
          onClose();
          setOpen(false);
        }}
        presentation={presentation}
      />
    );
  }

  render(
    <EditorAnnouncerProvider>
      <HeldPanel />
    </EditorAnnouncerProvider>,
  );

  return { onClose, saved, user: userEvent.setup() };
}

function nameField(name: string): HTMLElement {
  return screen.getByRole("textbox", { name: `Name of ${name}` });
}

function timeSelect(name: string): HTMLElement {
  return screen.getByRole("combobox", { name: `Time of ${name}` });
}

function removeButton(name: string): HTMLElement {
  return screen.getByRole("button", { name: `Remove ${name}` });
}

function addButton(): HTMLElement {
  return screen.getByRole("button", { name: "Add meal" });
}

function removalQuestion(name: string): HTMLElement {
  return screen.getByRole("group", { name: `Remove ${name}?` });
}

function cancelButton(): HTMLElement {
  return screen.getByRole("button", { name: "Cancel" });
}

function namesInOrder(): string[] {
  return screen
    .getAllByRole<HTMLInputElement>("textbox")
    .map((field) => field.value);
}

async function chooseTime(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  time: string,
) {
  await user.click(timeSelect(name));
  await user.click(await screen.findByRole("option", { name: time }));
}

async function retype(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  text: string,
) {
  await user.clear(nameField(name));
  if (text) await user.type(nameField(name), text);
}

async function expectStatus(message: string) {
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent(message),
  );
}

async function nextFrames() {
  await new Promise((resolve) => setTimeout(resolve, 50));
}

beforeEach(() => {
  stubBrowserApis();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the meals of the day", () => {
  it("lists each meal with its name, time and remove button", () => {
    // arrange, act
    renderPanel();

    // assert
    const rows = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    FOUR_MEALS.forEach(({ name, time }, index) => {
      expect(rows[index]).toContainElement(nameField(name));
      expect(nameField(name)).toHaveValue(name);
      expect(rows[index]).toContainElement(timeSelect(name));
      expect(timeSelect(name)).toHaveTextContent(time);
      expect(rows[index]).toContainElement(removeButton(name));
    });
  });
});

describe("a meal's name", () => {
  it("renames a meal when she leaves the field", async () => {
    // arrange
    const { saved, user } = renderPanel();

    // act
    await retype(user, "Lunch", "  Brunch ");
    expect(saved).not.toHaveBeenCalled();
    await user.tab();

    // assert
    expect(saved).toHaveBeenCalledOnce();
    expect(saved.mock.lastCall?.[0].meals[1]).toEqual({
      id: "meal-2",
      name: "Brunch",
      time: "12:30",
    });
    expect(nameField("Brunch")).toHaveValue("Brunch");
  });

  it("renames a meal on Enter", async () => {
    // arrange
    const { saved, user } = renderPanel();

    // act
    await retype(user, "Lunch", "Brunch{Enter}");

    // assert
    expect(saved).toHaveBeenCalledOnce();
    expect(saved.mock.lastCall?.[0].meals[1].name).toBe("Brunch");
    expect(nameField("Brunch")).toHaveFocus();
  });

  it.each([
    { typed: "", problem: "Give this meal a name." },
    { typed: "   ", problem: "Give this meal a name." },
    { typed: "x".repeat(41), problem: "Use 40 characters at most." },
  ])(
    "explains the name “$typed” and saves nothing",
    async ({ typed, problem }) => {
      // arrange
      const { saved, user } = renderPanel();

      // act
      await retype(user, "Lunch", typed);
      await user.tab();

      // assert
      expect(screen.getByRole("alert")).toHaveTextContent(problem);
      expect(nameField("Lunch")).toBeInvalid();
      expect(nameField("Lunch")).toHaveAccessibleDescription(problem);
      expect(nameField("Lunch")).toHaveValue(typed);
      expect(saved).not.toHaveBeenCalled();

      // act
      await user.click(nameField("Lunch"));
      await user.keyboard("{Escape}");

      // assert
      expect(nameField("Lunch")).toHaveValue("Lunch");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    },
  );

  it("takes a name of 40 characters", async () => {
    // arrange
    const { saved, user } = renderPanel();
    const longest = "x".repeat(40);

    // act
    await retype(user, "Lunch", longest);
    await user.tab();

    // assert
    expect(saved.mock.lastCall?.[0].meals[1].name).toBe(longest);
  });
});

describe("a meal's time", () => {
  it("moves a retimed meal to its place and keeps the focus on its time", async () => {
    // arrange
    const { saved, user } = renderPanel();
    timeSelect("Breakfast").focus();

    // act
    await user.keyboard("{Enter}");
    await screen.findByRole("listbox");
    await user.keyboard("13:00");
    await waitFor(() =>
      expect(screen.getByRole("option", { name: "13:00" })).toHaveFocus(),
    );
    await user.keyboard("{Enter}");

    // assert
    expect(namesInOrder()).toEqual(["Lunch", "Breakfast", "Snack", "Dinner"]);
    expect(saved.mock.lastCall?.[0].meals[1]).toEqual({
      id: "meal-1",
      name: "Breakfast",
      time: "13:00",
    });
    await expectStatus("Breakfast moved to 13:00, meal 2 of 4");
    expect(timeSelect("Breakfast")).toHaveFocus();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toContain(
      timeSelect("Breakfast"),
    );
  });

  it("keeps the focus when a key pressed on the closed select moves the meal", async () => {
    // arrange
    const { user } = renderPanel();
    timeSelect("Breakfast").focus();

    // act
    await user.keyboard("2");

    // assert
    expect(namesInOrder()).toEqual(["Lunch", "Snack", "Dinner", "Breakfast"]);
    expect(timeSelect("Breakfast")).toHaveFocus();
  });

  it("says nothing when a retimed meal keeps its place", async () => {
    // arrange
    const { saved, user } = renderPanel();

    // act
    await chooseTime(user, "Breakfast", "09:00");
    await nextFrames();

    // assert
    expect(saved).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("explains a taken time and keeps the saved one", async () => {
    // arrange
    const { saved, user } = renderPanel();
    const problem = "12:30 is taken by Lunch. Choose another time.";

    // act
    await chooseTime(user, "Snack", "12:30");

    // assert
    expect(screen.getByRole("alert")).toHaveTextContent(problem);
    expect(timeSelect("Snack")).toHaveTextContent("16:00");
    expect(timeSelect("Snack")).toHaveAttribute("aria-invalid", "true");
    expect(timeSelect("Snack")).toHaveAccessibleDescription(problem);
    expect(saved).not.toHaveBeenCalled();

    // act
    await chooseTime(user, "Snack", "15:00");

    // assert
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(timeSelect("Snack")).toHaveTextContent("15:00");
    expect(timeSelect("Snack")).not.toHaveAttribute("aria-invalid");
  });

  it("drops the taken-time problem when she keeps the saved time", async () => {
    // arrange
    const { saved, user } = renderPanel();
    await chooseTime(user, "Snack", "12:30");
    expect(screen.getByRole("alert")).toBeInTheDocument();

    // act
    await chooseTime(user, "Snack", "16:00");

    // assert
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(timeSelect("Snack")).toHaveTextContent("16:00");
    expect(timeSelect("Snack")).not.toHaveAttribute("aria-invalid");
    expect(saved).not.toHaveBeenCalled();
  });

  it("drops the taken-time problem once the time is free", async () => {
    // arrange
    const { user } = renderPanel();
    await chooseTime(user, "Snack", "12:30");
    expect(screen.getByRole("alert")).toBeInTheDocument();

    // act
    await chooseTime(user, "Lunch", "12:00");

    // assert
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // act
    await chooseTime(user, "Lunch", "12:30");

    // assert
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("adding a meal", () => {
  it("adds a meal in the widest gap with its name ready to type over", async () => {
    // arrange
    const { user } = renderPanel();

    // act
    await user.click(addButton());

    // assert
    const added = nameField("New meal") as HTMLInputElement;
    expect(namesInOrder()[1]).toBe("New meal");
    expect(timeSelect("New meal")).toHaveTextContent("10:30");
    expect(added).toHaveFocus();
    expect([added.selectionStart, added.selectionEnd]).toEqual([0, 8]);
    await expectStatus("New meal added at 10:30");
  });

  it("stops at 10 meals", async () => {
    // arrange
    const meals = Array.from({ length: 9 }, (_, index) => ({
      id: `meal-${index}`,
      name: `Meal ${index}`,
      time: `${String(index + 8).padStart(2, "0")}:00`,
    }));
    const { user } = renderPanel({ meals });

    // act
    await user.click(addButton());

    // assert
    expect(
      screen.queryByRole("button", { name: "Add meal" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("A day holds 10 meals at most."),
    ).toBeInTheDocument();
    expect(nameField("New meal")).toHaveFocus();
  });
});

describe("removing a meal", () => {
  it("removes a meal and moves on to the next one", async () => {
    // arrange
    const { user } = renderPanel();

    // act
    await user.click(removeButton("Snack"));

    // assert
    expect(namesInOrder()).toEqual(["Breakfast", "Lunch", "Dinner"]);
    await expectStatus("Snack removed");
    expect(removeButton("Dinner")).toHaveFocus();

    // act
    await user.click(removeButton("Dinner"));

    // assert
    expect(removeButton("Lunch")).toHaveFocus();
  });

  it("keeps the only meal", async () => {
    // arrange
    const { user } = renderPanel({ meals: FOUR_MEALS.slice(0, 2) });

    // act
    await user.click(removeButton("Lunch"));

    // assert
    expect(namesInOrder()).toEqual(["Breakfast"]);
    expect(
      screen.queryByRole("button", { name: /^Remove/ }),
    ).not.toBeInTheDocument();
    expect(nameField("Breakfast")).toHaveFocus();
  });
});

describe("removing a meal that holds food", () => {
  it("asks under the meal's row, naming the meal and the days that lose food", async () => {
    // arrange
    const { saved, user } = renderPanel({ filledMeals: LUNCH_ON_THREE_DAYS });

    // act
    await user.click(removeButton("Lunch"));

    // assert
    const question = removalQuestion("Lunch");
    const [, lunchRow] = within(
      screen.getByRole("list", { name: "Meals" }),
    ).getAllByRole("listitem");
    expect(lunchRow).toContainElement(question);
    expect(question).toHaveAccessibleDescription(
      "The food it holds on 3 days is removed too.",
    );
    expect(cancelButton()).toHaveFocus();
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toContain(
      question,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(saved).not.toHaveBeenCalled();
  });

  it("counts a single day in the singular", async () => {
    // arrange
    const { user } = renderPanel({ filledMeals: LUNCH_ON_THREE_DAYS });

    // act
    await user.click(removeButton("Dinner"));

    // assert
    expect(removalQuestion("Dinner")).toHaveAccessibleDescription(
      "The food it holds on 1 day is removed too.",
    );
  });

  it("removes a meal that holds nothing at once", async () => {
    // arrange
    const { saved, user } = renderPanel({ filledMeals: LUNCH_ON_THREE_DAYS });

    // act
    await user.click(removeButton("Snack"));

    // assert
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(namesInOrder()).toEqual(["Breakfast", "Lunch", "Dinner"]);
    expect(saved.mock.lastCall?.[0].filledMeals).toEqual(LUNCH_ON_THREE_DAYS);
  });

  it.each<{
    way: string;
    leave: (user: ReturnType<typeof userEvent.setup>) => Promise<void>;
  }>([
    { way: "Cancel", leave: (user) => user.click(cancelButton()) },
    { way: "Escape", leave: (user) => user.keyboard("{Escape}") },
    {
      way: "Escape pressed outside the question",
      leave: async (user) => {
        await user.click(nameField("Dinner"));
        await user.keyboard("{Escape}");
      },
    },
  ])("$way keeps the meal and its food", async ({ leave }) => {
    // arrange
    const { onClose, saved, user } = renderPanel({
      filledMeals: LUNCH_ON_THREE_DAYS,
    });
    await user.click(removeButton("Lunch"));

    // act
    await leave(user);

    // assert
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(removeButton("Lunch")).toHaveFocus();
    expect(saved).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("Escape takes back a half-typed name before it closes the question", async () => {
    // arrange
    const { user } = renderPanel({ filledMeals: LUNCH_ON_THREE_DAYS });
    await user.click(removeButton("Lunch"));
    await user.type(nameField("Dinner"), "time");

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(nameField("Dinner")).toHaveValue("Dinner");
    expect(removalQuestion("Lunch")).toBeInTheDocument();

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("Escape closes an open time list and leaves the question", async () => {
    // arrange
    const { user } = renderPanel({ filledMeals: LUNCH_ON_THREE_DAYS });
    await user.click(removeButton("Lunch"));
    await user.click(timeSelect("Dinner"));
    await screen.findByRole("listbox");

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(removalQuestion("Lunch")).toBeInTheDocument();
  });

  it("removes the meal and its food on every day once she confirms", async () => {
    // arrange
    const { saved, user } = renderPanel({ filledMeals: LUNCH_ON_THREE_DAYS });
    await user.click(removeButton("Lunch"));

    // act
    await user.click(screen.getByRole("button", { name: "Remove meal" }));

    // assert
    expect(namesInOrder()).toEqual(["Breakfast", "Snack", "Dinner"]);
    expect(saved).toHaveBeenCalledOnce();
    expect(saved.mock.lastCall?.[0].filledMeals).toEqual([DINNER_ON_MONDAY]);
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    await expectStatus("Lunch removed");
    expect(removeButton("Snack")).toHaveFocus();
  });

  it("moves the question to another row whose Remove is pressed", async () => {
    // arrange
    const { user } = renderPanel({ filledMeals: LUNCH_ON_THREE_DAYS });
    await user.click(removeButton("Lunch"));

    // act
    await user.click(removeButton("Dinner"));

    // assert
    expect(screen.getAllByRole("group")).toEqual([removalQuestion("Dinner")]);
    expect(cancelButton()).toHaveFocus();
  });

  it("returns to Cancel when the same Remove is pressed again", async () => {
    // arrange
    const { user } = renderPanel({ filledMeals: LUNCH_ON_THREE_DAYS });
    await user.click(removeButton("Lunch"));

    // act
    await user.click(removeButton("Lunch"));

    // assert
    expect(cancelButton()).toHaveFocus();
  });

  it("drops the question when another removal leaves its meal the only one", async () => {
    // arrange
    const { user } = renderPanel({
      meals: FOUR_MEALS.slice(0, 2),
      filledMeals: LUNCH_ON_THREE_DAYS.slice(0, 3),
    });
    await user.click(removeButton("Lunch"));

    // act
    await user.click(removeButton("Breakfast"));

    // assert
    expect(namesInOrder()).toEqual(["Lunch"]);
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(nameField("Lunch")).toHaveFocus();
  });
});

describe("the panel as a drawer", () => {
  it("Escape closes the removal question before it closes the drawer", async () => {
    // arrange
    const { onClose, saved, user } = renderPanel({
      filledMeals: LUNCH_ON_THREE_DAYS,
      presentation: "drawer",
    });
    await user.click(removeButton("Lunch"));
    expect(screen.getAllByRole("dialog")).toHaveLength(1);

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(removeButton("Lunch")).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(onClose).toHaveBeenCalledOnce();
    expect(saved).not.toHaveBeenCalled();
  });

  it("opens on its title", () => {
    // arrange, act
    renderPanel({ presentation: "drawer" });

    // assert
    expect(document.activeElement).toHaveTextContent(/^Meals & times$/);
  });

  it("Escape takes back a half-typed name before it closes the drawer", async () => {
    // arrange
    const { onClose, saved, user } = renderPanel({ presentation: "drawer" });
    await user.type(nameField("Lunch"), "eon");

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(nameField("Lunch")).toHaveValue("Lunch");
    expect(onClose).not.toHaveBeenCalled();

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(onClose).toHaveBeenCalledOnce();
    expect(saved).not.toHaveBeenCalled();
  });

  it("saves a half-typed name when a press beside the drawer closes it", async () => {
    // arrange
    const { onClose, saved, user } = renderPanel({ presentation: "drawer" });
    await user.type(nameField("Lunch"), "eon");
    const backdrop = screen.getByRole("dialog").previousElementSibling;
    if (!backdrop) throw new Error("The drawer has no backdrop");

    // act
    await user.click(backdrop);

    // assert
    expect(onClose).toHaveBeenCalledOnce();
    expect(saved).toHaveBeenCalledOnce();
    expect(saved.mock.lastCall?.[0].meals[1].name).toBe("Luncheon");
  });

  it("announces from inside the drawer, which hides the page", async () => {
    // arrange
    const { user } = renderPanel({ presentation: "drawer" });

    // act
    await user.click(removeButton("Snack"));

    // assert
    await waitFor(() =>
      expect(
        within(screen.getByRole("dialog")).getByRole("status"),
      ).toHaveTextContent("Snack removed"),
    );
  });

  it("says the news of a change before its own message", async () => {
    // arrange
    const { user } = renderPanel({
      changeNews: ["Refit can no longer be undone"],
    });

    // act
    await user.click(removeButton("Snack"));

    // assert
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        /^Refit can no longer be undone\. Snack removed$/,
      ),
    );
  });

  it("says the news of a change from inside the drawer, with a change that says nothing else too", async () => {
    // arrange
    const { user } = renderPanel({
      presentation: "drawer",
      changeNews: ["Refit can no longer be undone"],
    });

    // act
    await user.type(nameField("Lunch"), "eon");
    await user.tab();

    // assert
    await waitFor(() =>
      expect(
        within(screen.getByRole("dialog")).getByRole("status"),
      ).toHaveTextContent(/^Refit can no longer be undone$/),
    );
  });
});
