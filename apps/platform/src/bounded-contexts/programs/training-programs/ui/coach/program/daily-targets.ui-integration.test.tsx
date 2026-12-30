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
import { createRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { OwnFormulaView } from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import {
  DailyTargetsCalculation,
  type DailyTargets,
  type OwnFormulaCopy,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { stubBrowserApis } from "~test-support/program-session-harness";

import { DailyTargetsPage } from "./daily-targets";
import { EditorAnnouncerProvider } from "./editor-announcer";
import { FormulaSelect } from "./formula-select";
import type { DraftView } from "./use-builder-state";

type Client = DraftView["client"];
type Facts = DraftView["nutritionFacts"];
type User = ReturnType<typeof userEvent.setup>;

const MARA: Client = {
  clientId: "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11",
  firstName: "Mara",
  lastName: "Ionescu",
  gender: "female",
};

const NO_FLAGS: Facts["healthFlags"] = {
  chronicCondition: false,
  chronicMedication: false,
  pregnant: false,
  postpartum: false,
  breastfeeding: false,
};

const FACTS: Facts = {
  ageYears: 34,
  heightCm: 180,
  weightKg: 70.6,
  activityLevel: "Active",
  healthFlags: NO_FLAGS,
  mealHabits: null,
};

const LOW_ENERGY_DAYS: OwnFormulaView = {
  id: "0d0f6f0e-3f63-4b0c-8a4e-5b7a1c1f2e01",
  name: "Low energy days",
  weightMultiplier: 8,
  heightMultiplier: 5,
  ageMultiplier: -3,
  constant: 0,
};

const STRENGTH_CLIENTS: OwnFormulaView = {
  id: "0d0f6f0e-3f63-4b0c-8a4e-5b7a1c1f2e02",
  name: "Strength clients",
  weightMultiplier: 10,
  heightMultiplier: 6,
  ageMultiplier: -4,
  constant: -150,
};

const STRENGTH_COPY: OwnFormulaCopy = {
  formulaId: STRENGTH_CLIENTS.id,
  name: "Strength clients",
  weightMultiplier: 10,
  heightMultiplier: 6,
  ageMultiplier: -4,
  constant: -150,
};

const RECOMMENDED = "Mifflin-St Jeor (recommended)";
const REFUSAL =
  "This formula gives -120 kcal for Mara Ionescu. A resting rate must be above zero.";
const CALORIES_PROBLEM = "Enter whole calories from 1 to 9,999.";
const LIMITS_PROBLEM = "Enter a percentage that gives 1 to 9,999 kcal.";
const PERCENT_PROBLEM =
  "Enter a percentage of 0 or more, with at most 2 decimals.";
const SHARE_PROBLEM = "Enter a whole percentage from 0 to 100.";

type Arrangement = {
  gender?: Client["gender"];
  facts?: Partial<Facts>;
  dailyCalories?: number;
  stored?: DailyTargets;
  ownFormula?: OwnFormulaCopy;
  ownFormulas?: OwnFormulaView[];
};

function HeldPage({
  client,
  facts,
  initial,
  ownFormulas,
  onChange,
}: {
  client: Client;
  facts: Facts;
  initial: DailyTargets | undefined;
  ownFormulas: OwnFormulaView[];
  onChange: (targets: DailyTargets) => void;
}) {
  const [stored, setStored] = useState(initial);

  return (
    <EditorAnnouncerProvider>
      <DailyTargetsPage
        client={client}
        facts={facts}
        onChange={(targets) => {
          onChange(targets);
          setStored(targets);
        }}
        ownFormulas={ownFormulas}
        stored={stored}
      />
    </EditorAnnouncerProvider>
  );
}

function savedWith(client: Client, facts: Facts, kcal: number): DailyTargets {
  const calculation = new DailyTargetsCalculation({
    ...facts,
    gender: client.gender,
  });

  return calculation.withDailyCalories(calculation.shown(undefined), kcal);
}

function chosenWith(
  client: Client,
  facts: Facts,
  formula: OwnFormulaCopy,
): DailyTargets {
  const calculation = new DailyTargetsCalculation({
    ...facts,
    gender: client.gender,
  });

  return calculation.withOwnFormula(calculation.shown(undefined), formula);
}

function renderPage({
  gender = "female",
  facts: known = {},
  dailyCalories,
  stored,
  ownFormula,
  ownFormulas = [LOW_ENERGY_DAYS, STRENGTH_CLIENTS],
}: Arrangement = {}) {
  const client = { ...MARA, gender };
  const facts = { ...FACTS, ...known };
  const onChange = vi.fn<(targets: DailyTargets) => void>();
  const chosen = ownFormula && chosenWith(client, facts, ownFormula);
  render(
    <HeldPage
      client={client}
      facts={facts}
      initial={
        dailyCalories === undefined
          ? (stored ?? chosen)
          : savedWith(client, facts, dailyCalories)
      }
      onChange={onChange}
      ownFormulas={ownFormulas}
    />,
  );

  return { onChange, user: userEvent.setup() };
}

function adjustmentField(): HTMLElement {
  return screen.getByRole("textbox", { name: "Adjustment" });
}

function directionSelect(): HTMLElement {
  return screen.getByRole("combobox", { name: "Below or above maintenance" });
}

function formulaSelect(): HTMLElement {
  return screen.getByRole("combobox", { name: "Formula" });
}

function caloriesField(): HTMLElement {
  return screen.getByRole("textbox", { name: "Daily calories" });
}

type MacroName = "Protein" | "Carbs" | "Fat";

function macrosCard(): HTMLElement {
  return screen.getByRole("region", { name: "Macros" });
}

function shareField(macro: MacroName): HTMLElement {
  return screen.getByRole("textbox", { name: `${macro} share` });
}

function amounts(macro: MacroName): (string | null)[] {
  const macroRow = screen
    .getByRole("rowheader", { name: macro })
    .closest("tr") as HTMLElement;
  const [, grams, gramsPerKg] = within(macroRow).getAllByRole("cell");

  return [grams.textContent, gramsPerKg.textContent];
}

function tiles(): (string | null)[] {
  return within(macrosCard())
    .getAllByRole("definition")
    .map((tile) => tile.textContent);
}

function barSegments(): string[] {
  return Array.from(
    macrosCard().querySelectorAll<HTMLElement>("[style*='flex-grow']"),
  ).map((segment) => segment.style.flexGrow);
}

function row(label: string): HTMLElement {
  return screen.getByText(label).parentElement as HTMLElement;
}

async function enter(user: User, field: HTMLElement, text: string) {
  await user.clear(field);
  if (text !== "") await user.type(field, text);
  await user.tab();
}

async function choose(user: User, select: HTMLElement, option: string) {
  await user.click(select);
  await user.click(await screen.findByRole("option", { name: option }));
}

beforeEach(() => {
  stubBrowserApis();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the Calories card", () => {
  it("starts with her resting rate and maintenance and no target", () => {
    // arrange, act
    renderPage();

    // assert
    expect(
      screen.getByRole("region", { name: "Calories" }),
    ).toBeInTheDocument();
    expect(row("Resting rate")).toHaveTextContent("1,500 kcal");
    expect(row("Maintenance")).toHaveTextContent("2,325 kcal");
    expect(
      screen.getByRole("combobox", { name: "Activity" }),
    ).toHaveTextContent("Active × 1.55");
    expect(adjustmentField()).toHaveValue("");
    expect(directionSelect()).toHaveTextContent("Below");
    expect(caloriesField()).toHaveValue("");
    expect(formulaSelect()).toHaveTextContent(RECOMMENDED);
  });

  it("works out the daily calories from a percentage below, then above", async () => {
    // arrange
    const { user } = renderPage();

    // act
    await enter(user, adjustmentField(), "10");

    // assert
    expect(caloriesField()).toHaveValue("2,093");

    // act
    await choose(user, directionSelect(), "Above");

    // assert
    expect(caloriesField()).toHaveValue("2,558");
    expect(adjustmentField()).toHaveValue("10");
  });

  it("takes typed calories as they are, and the percentage follows", async () => {
    // arrange
    const { user } = renderPage();

    // act
    await enter(user, caloriesField(), "2500");

    // assert
    expect(caloriesField()).toHaveValue("2,500");
    expect(adjustmentField()).toHaveValue("7.53");
    expect(directionSelect()).toHaveTextContent("Above");
  });

  it("keeps the percentage when the activity changes", async () => {
    // arrange
    const { user } = renderPage();
    await enter(user, adjustmentField(), "10");

    // act
    await choose(
      user,
      screen.getByRole("combobox", { name: "Activity" }),
      "Mostly sitting × 1.2",
    );

    // assert
    expect(row("Maintenance")).toHaveTextContent("1,800 kcal");
    expect(adjustmentField()).toHaveValue("10");
    expect(caloriesField()).toHaveValue("1,620");
  });

  it("leaves an empty field without a problem or a change", async () => {
    // arrange
    const { onChange, user } = renderPage();

    // act
    await user.click(adjustmentField());
    await user.tab();
    await user.tab();
    expect(caloriesField()).toHaveFocus();
    await user.tab();

    // assert
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each([
    { cleared: "the adjustment", field: adjustmentField },
    { cleared: "the daily calories", field: caloriesField },
  ])("removes the target when $cleared is cleared", async ({ field }) => {
    // arrange
    const { onChange, user } = renderPage({ dailyCalories: 2000 });

    // act
    await enter(user, field(), "");

    // assert
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ adjustmentPercent: null, dailyCalories: null }),
    );
    expect(adjustmentField()).toHaveValue("");
    expect(caloriesField()).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    {
      field: caloriesField,
      saved: "2,000",
      text: "0",
      problem: CALORIES_PROBLEM,
    },
    {
      field: adjustmentField,
      saved: "13.98",
      text: "100",
      problem: LIMITS_PROBLEM,
    },
    {
      field: adjustmentField,
      saved: "13.98",
      text: "abc",
      problem: PERCENT_PROBLEM,
    },
  ])(
    "names a value outside its limits and saves nothing: $text",
    async ({ field, saved, text, problem }) => {
      // arrange
      const { onChange, user } = renderPage({ dailyCalories: 2000 });

      // act
      await enter(user, field(), text);

      // assert
      expect(screen.getByRole("alert")).toHaveTextContent(problem);
      expect(field()).toHaveValue(text);
      expect(field()).toBeInvalid();
      expect(field()).toHaveAccessibleDescription(
        expect.stringContaining(problem),
      );

      // act
      await user.type(field(), "{Escape}");

      // assert
      expect(field()).toHaveValue(saved);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(onChange).not.toHaveBeenCalled();
    },
  );

  it("refuses a direction that takes the calories outside their limits, and changes nothing", async () => {
    // arrange
    const { onChange, user } = renderPage({ dailyCalories: 5000 });
    const percent = "115.05";
    expect(adjustmentField()).toHaveValue(percent);

    // act
    await choose(user, directionSelect(), "Below");

    // assert
    expect(screen.getByRole("alert")).toHaveTextContent(LIMITS_PROBLEM);
    expect(directionSelect()).toHaveTextContent("Above");
    expect(directionSelect()).toHaveAccessibleDescription(LIMITS_PROBLEM);
    expect(adjustmentField()).toBeValid();
    expect(caloriesField()).toHaveValue("5,000");
    expect(onChange).not.toHaveBeenCalled();

    // act
    await user.click(adjustmentField());
    await user.tab();

    // assert
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(adjustmentField()).toHaveValue(percent);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("drops a refused direction's problem once the activity changes", async () => {
    // arrange
    const { user } = renderPage({ dailyCalories: 5000 });
    await choose(user, directionSelect(), "Below");
    expect(screen.getByRole("alert")).toHaveTextContent(LIMITS_PROBLEM);

    // act
    await choose(
      user,
      screen.getByRole("combobox", { name: "Activity" }),
      "Mostly sitting × 1.2",
    );

    // assert
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("saves no direction for a percentage hidden behind text it cannot read", async () => {
    // arrange
    const { onChange, user } = renderPage();
    await enter(user, adjustmentField(), "10");
    await enter(user, adjustmentField(), "abc");
    onChange.mockClear();

    // act
    await choose(user, directionSelect(), "Above");

    // assert
    expect(onChange).not.toHaveBeenCalled();
    expect(caloriesField()).toHaveValue("2,093");
    expect(directionSelect()).toHaveTextContent("Below");
    expect(adjustmentField()).toHaveValue("abc");
    expect(screen.getByRole("alert")).toHaveTextContent(PERCENT_PROBLEM);
  });

  it("takes 0 % as her maintenance, and a direction then changes nothing", async () => {
    // arrange
    const { onChange, user } = renderPage();

    // act
    await enter(user, adjustmentField(), "0");

    // assert
    expect(caloriesField()).toHaveValue("2,325");
    expect(onChange).toHaveBeenCalledOnce();

    // act
    await choose(user, directionSelect(), "Above");

    // assert
    expect(directionSelect()).toHaveTextContent("Above");
    expect(caloriesField()).toHaveValue("2,325");
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("refuses a percentage by the calories her latest weight gives", async () => {
    // arrange
    const { onChange, user } = renderPage({
      facts: { weightKg: 72 },
      stored: savedWith(MARA, FACTS, 2558),
    });
    expect(row("Maintenance")).toHaveTextContent("2,325 kcal");

    // act
    await enter(user, adjustmentField(), "330");

    // assert
    expect(screen.getByRole("alert")).toHaveTextContent(LIMITS_PROBLEM);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("leaves a saved percentage alone when her latest weight would refuse it", async () => {
    // arrange
    const { onChange, user } = renderPage({
      facts: { weightKg: 72 },
      stored: savedWith(MARA, FACTS, 9999),
    });

    // act
    await user.click(adjustmentField());
    await user.tab();

    // assert
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("takes a percentage refused below once she chooses Above", async () => {
    // arrange
    const { onChange, user } = renderPage();
    await enter(user, adjustmentField(), "100");
    expect(screen.getByRole("alert")).toHaveTextContent(LIMITS_PROBLEM);

    // act
    await choose(user, directionSelect(), "Above");

    // assert
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ adjustmentPercent: 100, dailyCalories: 4650 }),
    );
    expect(adjustmentField()).toHaveValue("100");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("asks for the formula version when her gender is Prefer not to say", async () => {
    // arrange
    const { user } = renderPage({ gender: "prefer_not_to_say" });
    const versions = screen.getByRole("group", {
      name: "Gender · Prefer not to say",
    });
    const female = within(versions).getByRole("radio", { name: "Female" });
    const male = within(versions).getByRole("radio", { name: "Male" });
    expect(female).not.toBeChecked();
    expect(male).not.toBeChecked();
    expect(row("Resting rate")).toHaveTextContent("Not known");

    // act
    male.focus();
    await user.keyboard(" ");

    // assert
    expect(male).toBeChecked();
    expect(row("Resting rate")).toHaveTextContent("1,666 kcal");
  });

  it("has no gender row for a female client", () => {
    // arrange, act
    renderPage();

    // assert
    expect(screen.queryByText(/^Gender/)).not.toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  });

  it.each([
    { missing: "Weight is missing.", facts: { weightKg: null } },
    { missing: "Height is missing.", facts: { heightCm: null } },
    {
      missing: "Weight and height are missing.",
      facts: { weightKg: null, heightCm: null },
    },
  ])(
    "names what is missing and still takes typed calories: $missing",
    async ({ missing, facts }) => {
      // arrange
      const { onChange, user } = renderPage({ facts });
      expect(
        screen.getByText(`${missing} You can still type the daily calories.`),
      ).toBeInTheDocument();
      expect(row("Resting rate")).toHaveTextContent("Not known");
      expect(row("Maintenance")).toHaveTextContent("Not known");
      expect(adjustmentField()).toBeDisabled();
      expect(directionSelect()).toBeDisabled();

      // act
      await enter(user, caloriesField(), "1900");

      // assert
      expect(onChange).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          adjustmentPercent: null,
          dailyCalories: 1900,
        }),
      );
      expect(caloriesField()).toHaveValue("1,900");
    },
  );

  it("asks for an activity when her profile has none", () => {
    // arrange, act
    renderPage({ facts: { activityLevel: null } });

    // assert
    expect(
      screen.getByRole("combobox", { name: "Activity" }),
    ).toHaveTextContent("Choose activity");
    expect(row("Maintenance")).toHaveTextContent("Not known");
  });
});

describe("the Formula select", () => {
  function optionNames(): (string | null)[] {
    return screen.getAllByRole("option").map((option) => option.textContent);
  }

  function checkedOptions(): HTMLElement[] {
    return screen
      .getAllByRole("option")
      .filter((option) => option.dataset.state === "checked");
  }

  function renderSelect(ownFormulas = [LOW_ENERGY_DAYS, STRENGTH_CLIENTS]) {
    const calculation = new DailyTargetsCalculation({
      ...FACTS,
      gender: "female",
    });
    const listWhenCalled: (HTMLElement | null)[] = [];
    const noteList = () => {
      listWhenCalled.push(screen.queryByRole("listbox"));
    };
    const onChange = vi.fn();
    const onNewFormula = vi.fn(noteList);
    const onManageFormulas = vi.fn(noteList);
    render(
      <FormulaSelect
        calculation={calculation}
        clientName="Mara Ionescu"
        onChange={onChange}
        onManageFormulas={onManageFormulas}
        onNewFormula={onNewFormula}
        ownFormulas={ownFormulas}
        targets={calculation.shown(undefined)}
        triggerRef={createRef()}
      />,
    );

    return {
      callbacks: {
        "New formula": onNewFormula,
        "Manage formulas": onManageFormulas,
      },
      listWhenCalled,
      onChange,
      user: userEvent.setup(),
    };
  }

  it("lists the recommended formula, her own, then the two actions", async () => {
    // arrange
    const { user } = renderPage();

    // act
    await user.click(formulaSelect());

    // assert
    expect(optionNames()).toEqual([
      RECOMMENDED,
      "Low energy days",
      "Strength clients",
      "New formula",
      "Manage formulas",
    ]);
    const separator = screen
      .getByRole("listbox")
      .querySelector("[data-slot='select-separator']");
    expect(separator?.previousElementSibling).toBe(
      screen.getByRole("option", { name: "Strength clients" }),
    );
    expect(separator?.nextElementSibling).toBe(
      screen.getByRole("option", { name: "New formula" }),
    );
    expect(checkedOptions()).toEqual([
      screen.getByRole("option", { name: RECOMMENDED }),
    ]);
  });

  it("offers nothing to manage while she has no formulas", async () => {
    // arrange
    const { user } = renderPage({ ownFormulas: [] });

    // act
    await user.click(formulaSelect());

    // assert
    expect(optionNames()).toEqual([RECOMMENDED, "New formula"]);
  });

  it("goes back to the recommended formula without a copy", async () => {
    // arrange
    const { onChange, user } = renderPage();
    await choose(user, formulaSelect(), "Low energy days");
    expect(formulaSelect()).toHaveTextContent("Low energy days");
    expect(row("Resting rate")).toHaveTextContent("1,363 kcal");

    // act
    await choose(user, formulaSelect(), RECOMMENDED);

    // assert
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange.mock.lastCall?.[0]).not.toHaveProperty("ownFormula");
    expect(formulaSelect()).toHaveTextContent(RECOMMENDED);
    expect(row("Resting rate")).toHaveTextContent("1,500 kcal");
  });

  it("copies the chosen formula with its numbers", async () => {
    // arrange
    const { onChange, user } = renderPage();

    // act
    await choose(user, formulaSelect(), "Strength clients");

    // assert
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        ownFormula: STRENGTH_COPY,
        restingRateKcal: 1500,
      }),
    );
    expect(row("Resting rate")).toHaveTextContent("1,500 kcal");
    expect(formulaSelect()).not.toHaveAccessibleDescription();
  });

  it("puts the gender row away for an own formula and brings her pick back", async () => {
    // arrange
    const { user } = renderPage({ gender: "prefer_not_to_say" });
    await user.click(screen.getByRole("radio", { name: "Male" }));

    // act
    await choose(user, formulaSelect(), "Strength clients");

    // assert
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(screen.queryByText(/^Gender/)).not.toBeInTheDocument();

    // act
    await choose(user, formulaSelect(), RECOMMENDED);

    // assert
    expect(screen.getByRole("radio", { name: "Male" })).toBeChecked();
    expect(row("Resting rate")).toHaveTextContent("1,666 kcal");
  });

  describe("a formula that gives zero or less", () => {
    const TOO_LOW: OwnFormulaView = {
      ...STRENGTH_CLIENTS,
      id: LOW_ENERGY_DAYS.id,
      name: "Too low",
      constant: -1770,
    };

    it.each([
      { next: "Strength clients", saves: 1 },
      { next: RECOMMENDED, saves: 0 },
    ])(
      "is refused with the reason until her next choice: $next",
      async ({ next, saves }) => {
        // arrange
        const { onChange, user } = renderPage({
          ownFormulas: [STRENGTH_CLIENTS, TOO_LOW],
        });

        // act
        await choose(user, formulaSelect(), "Too low");

        // assert
        expect(onChange).not.toHaveBeenCalled();
        expect(formulaSelect()).toHaveTextContent(RECOMMENDED);
        expect(screen.getByRole("alert")).toHaveTextContent(REFUSAL);
        expect(formulaSelect()).toHaveAccessibleDescription(REFUSAL);
        expect(formulaSelect()).not.toHaveAttribute("aria-invalid");

        // act
        await choose(user, formulaSelect(), next);

        // assert
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(formulaSelect()).not.toHaveAccessibleDescription();
        expect(onChange).toHaveBeenCalledTimes(saves);
      },
    );

    it("keeps the reason when she leaves the list without choosing", async () => {
      // arrange
      const { user } = renderPage({ ownFormulas: [TOO_LOW] });
      await choose(user, formulaSelect(), "Too low");

      // act
      await user.click(formulaSelect());
      await user.keyboard("{Escape}");

      // assert
      expect(screen.getByRole("alert")).toHaveTextContent(REFUSAL);
    });

    it("drops the reason when she chooses the current formula by keyboard", async () => {
      // arrange
      const { user } = renderPage({ ownFormulas: [TOO_LOW] });
      await choose(user, formulaSelect(), "Too low");

      // act
      formulaSelect().focus();
      await user.keyboard("{Enter}");
      await user.keyboard("{Enter}");

      // assert
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it.each([
      { latest: "the same weight", weightKg: 70.6 },
      { latest: "a weight that would give more than zero", weightKg: 90 },
    ])("stays explained once stored, with $latest", ({ weightKg }) => {
      // arrange
      const ownFormula = { ...STRENGTH_COPY, constant: -1770 };
      const stored = chosenWith(MARA, FACTS, ownFormula);
      expect(stored.restingRateKcal).toBeNull();

      // act
      renderPage({ facts: { weightKg }, ownFormulas: [], stored });

      // assert
      expect(row("Resting rate")).toHaveTextContent("Not known");
      expect(formulaSelect()).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByRole("alert")).toHaveTextContent(REFUSAL);
      expect(formulaSelect()).toHaveAccessibleDescription(
        `Deleted since you chose it ${REFUSAL}`,
      );
    });

    it("is not refused while her weight is missing", async () => {
      // arrange
      const { onChange, user } = renderPage({
        facts: { weightKg: null },
        ownFormulas: [TOO_LOW],
      });

      // act
      await choose(user, formulaSelect(), "Too low");

      // assert
      expect(onChange).toHaveBeenCalledOnce();
      expect(formulaSelect()).toHaveTextContent("Too low");
      expect(row("Resting rate")).toHaveTextContent("Not known");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(formulaSelect()).not.toHaveAttribute("aria-invalid");
    });
  });

  it.each([
    { change: "numbers", saved: { ...STRENGTH_CLIENTS, constant: -200 } },
    { change: "name", saved: { ...STRENGTH_CLIENTS, name: "Lifters" } },
  ])(
    "says when the saved formula's $change changed, until she chooses it again",
    async ({ saved }) => {
      // arrange
      const { onChange, user } = renderPage({
        ownFormula: STRENGTH_COPY,
        ownFormulas: [saved],
      });
      expect(formulaSelect()).toHaveTextContent("Strength clients");
      expect(formulaSelect()).toHaveAccessibleDescription(
        "Changed since you chose it",
      );

      // act
      await user.click(formulaSelect());

      // assert
      expect(checkedOptions()).toEqual([]);

      // act
      await user.click(screen.getByRole("option", { name: saved.name }));

      // assert
      expect(onChange).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          ownFormula: {
            ...STRENGTH_COPY,
            name: saved.name,
            constant: saved.constant,
          },
        }),
      );
      expect(formulaSelect()).toHaveTextContent(saved.name);
      expect(
        screen.queryByText("Changed since you chose it"),
      ).not.toBeInTheDocument();
    },
  );

  it("says when the saved formula was deleted and keeps the name", async () => {
    // arrange
    const { user } = renderPage({
      ownFormula: STRENGTH_COPY,
      ownFormulas: [LOW_ENERGY_DAYS],
    });
    expect(formulaSelect()).toHaveTextContent("Strength clients");
    expect(formulaSelect()).toHaveAccessibleDescription(
      "Deleted since you chose it",
    );

    // act
    await user.click(formulaSelect());

    // assert
    expect(checkedOptions()).toEqual([]);
  });

  it("checks the saved formula the copy still matches, without a note", async () => {
    // arrange
    const { user } = renderPage({ ownFormula: STRENGTH_COPY });
    expect(formulaSelect()).not.toHaveAccessibleDescription();

    // act
    await user.click(formulaSelect());

    // assert
    expect(checkedOptions()).toEqual([
      screen.getByRole("option", { name: "Strength clients" }),
    ]);
  });

  it.each(["New formula", "Manage formulas"] as const)(
    "runs %s once the list is closed and keeps the chosen formula",
    async (action) => {
      // arrange
      const { callbacks, listWhenCalled, onChange, user } = renderSelect();

      // act
      await choose(user, formulaSelect(), action);

      // assert
      await waitFor(() => expect(callbacks[action]).toHaveBeenCalledOnce());
      expect(listWhenCalled).toEqual([null]);
      expect(formulaSelect()).toHaveTextContent(RECOMMENDED);
      await waitFor(() => expect(formulaSelect()).toHaveFocus());
      expect(onChange).not.toHaveBeenCalled();
    },
  );

  it("reaches New formula by keyboard", async () => {
    // arrange
    const { callbacks, user } = renderSelect([]);

    // act
    await user.tab();
    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(screen.getByRole("option", { name: RECOMMENDED })).toHaveFocus(),
    );
    await user.keyboard("{ArrowDown}");
    await waitFor(() =>
      expect(screen.getByRole("option", { name: "New formula" })).toHaveFocus(),
    );
    await user.keyboard("{Enter}");

    // assert
    await waitFor(() =>
      expect(callbacks["New formula"]).toHaveBeenCalledOnce(),
    );
  });

  it("starts no action from letters typed on the closed select", async () => {
    // arrange
    const { callbacks, user } = renderSelect();

    // act
    await user.tab();
    await user.keyboard("new");
    await user.keyboard("{Enter}");
    await screen.findByRole("listbox");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(formulaSelect()).toHaveFocus());

    // assert
    expect(callbacks["New formula"]).not.toHaveBeenCalled();
    expect(formulaSelect()).toHaveTextContent(RECOMMENDED);
  });
});

describe("the Macros card", () => {
  const UNKNOWN = "—Not known";

  it("shows each macro's share, grams and grams per kg", () => {
    // arrange, act
    renderPage({ dailyCalories: 2160 });

    // assert
    expect(shareField("Protein")).toHaveValue("30");
    expect(amounts("Protein")).toEqual(["162g", "2.29"]);
    expect(shareField("Carbs")).toHaveValue("40");
    expect(amounts("Carbs")).toEqual(["216g", "3.06"]);
    expect(shareField("Fat")).toHaveValue("30");
    expect(amounts("Fat")).toEqual(["72g", "1.02"]);
    expect(tiles()).toEqual(["2,160", "162g", "216g", "72g"]);
    expect(barSegments()).toEqual(["30", "40", "30"]);
  });

  it("says how far the shares are off and keeps the last valid macros", async () => {
    // arrange
    const { onChange, user } = renderPage({ dailyCalories: 2160 });

    // act
    await enter(user, shareField("Protein"), "25");

    // assert
    expect(
      within(macrosCard()).getByText("5 % left to assign"),
    ).toBeInTheDocument();
    for (const macro of ["Protein", "Carbs", "Fat"] as const) {
      expect(shareField(macro)).toHaveAccessibleDescription(
        expect.stringContaining("5 % left to assign"),
      );
      expect(shareField(macro)).toBeValid();
    }
    expect(amounts("Protein")).toEqual(["162g", "2.29"]);
    expect(tiles()).toEqual(["2,160", "162g", "216g", "72g"]);
    expect(barSegments()).toEqual(["30", "40", "30"]);

    // act
    await enter(user, shareField("Carbs"), "50");

    // assert
    expect(within(macrosCard()).getByText("5 % too much")).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();

    // act
    await enter(user, shareField("Carbs"), "45");

    // assert
    expect(
      within(macrosCard()).queryByText(/left to assign|too much/),
    ).not.toBeInTheDocument();
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        dailyCalories: 2160,
        macroShares: { protein: 25, carbs: 45, fat: 30 },
      }),
    );
    expect(amounts("Protein")[0]).toBe("135g");
  });

  it("saves nothing when unfinished shares go back to the saved ones", async () => {
    // arrange
    const { onChange, user } = renderPage({ dailyCalories: 2160 });
    await enter(user, shareField("Protein"), "25");

    // act
    await enter(user, shareField("Protein"), "30");

    // assert
    expect(
      within(macrosCard()).queryByText("5 % left to assign"),
    ).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("moves the grams with the calories while the shares are unfinished", async () => {
    // arrange
    const { user } = renderPage({ dailyCalories: 2160 });
    await enter(user, shareField("Protein"), "25");

    // act
    await enter(user, caloriesField(), "2000");

    // assert
    expect(amounts("Protein")[0]).toBe("150g");
    expect(shareField("Protein")).toHaveValue("25");
  });

  it.each(["33.5", "101", ""])(
    "refuses a share that is not a whole number from 0 to 100: %j",
    async (text) => {
      // arrange
      const { onChange, user } = renderPage({ dailyCalories: 2160 });
      await enter(user, shareField("Carbs"), "35");

      // act
      await enter(user, shareField("Protein"), text);

      // assert
      expect(screen.getByRole("alert")).toHaveTextContent(SHARE_PROBLEM);
      expect(shareField("Protein")).toHaveValue(text);
      expect(shareField("Protein")).toBeInvalid();
      expect(shareField("Protein")).toHaveAccessibleDescription(
        expect.stringContaining(SHARE_PROBLEM),
      );
      expect(
        within(macrosCard()).queryByText("5 % left to assign"),
      ).not.toBeInTheDocument();

      // act
      await user.type(shareField("Protein"), "{Escape}");

      // assert
      expect(shareField("Protein")).toHaveValue("30");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(
        within(macrosCard()).getByText("5 % left to assign"),
      ).toBeInTheDocument();
      expect(onChange).not.toHaveBeenCalled();
    },
  );

  it.each([
    { cleared: "Escape", keys: "{Escape}" },
    { cleared: "typing the accepted share again", keys: "30{Enter}" },
  ])(
    "holds a completed split while a share is refused, and saves it after $cleared",
    async ({ keys }) => {
      // arrange
      const { onChange, user } = renderPage({ dailyCalories: 2160 });
      await enter(user, shareField("Protein"), "33.5");

      // act
      await enter(user, shareField("Carbs"), "35");
      await enter(user, shareField("Fat"), "35");
      await new Promise((resolve) => requestAnimationFrame(resolve));

      // assert
      expect(onChange).not.toHaveBeenCalled();
      expect(shareField("Protein")).toHaveValue("33.5");
      expect(screen.getByRole("alert")).toHaveTextContent(SHARE_PROBLEM);
      expect(tiles()).toEqual(["2,160", "162g", "216g", "72g"]);
      expect(screen.getByRole("status")).toBeEmptyDOMElement();

      // act
      await user.clear(shareField("Protein"));
      await user.type(shareField("Protein"), keys);

      // assert
      expect(onChange).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          macroShares: { protein: 30, carbs: 35, fat: 35 },
        }),
      );
      expect(shareField("Protein")).toHaveValue("30");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(tiles()).toEqual(["2,160", "162g", "189g", "84g"]);
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          "Shares add up to 100 %.",
        ),
      );
    },
  );

  it("holds a completed split until every refused share is cleared", async () => {
    // arrange
    const { onChange, user } = renderPage({ dailyCalories: 2160 });
    await enter(user, shareField("Protein"), "20");
    await enter(user, shareField("Carbs"), "abc");
    await enter(user, shareField("Protein"), "abc");
    await enter(user, shareField("Fat"), "40");

    // act
    await user.type(shareField("Protein"), "{Escape}");

    // assert
    expect(onChange).not.toHaveBeenCalled();

    // act
    await user.type(shareField("Carbs"), "{Escape}");

    // assert
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        macroShares: { protein: 20, carbs: 40, fat: 40 },
      }),
    );
  });

  it("ties the problem to each refused share", async () => {
    // arrange
    const { user } = renderPage({ dailyCalories: 2160 });

    // act
    await enter(user, shareField("Protein"), "abc");
    await enter(user, shareField("Fat"), "101");

    // assert
    for (const macro of ["Protein", "Fat"] as const) {
      expect(shareField(macro)).toHaveAccessibleDescription(
        expect.stringContaining(SHARE_PROBLEM),
      );
    }
  });

  it("shows dashes for grams without calories, and for grams per kg without a weight", async () => {
    // arrange, act
    const { user } = renderPage({ facts: { weightKg: null } });

    // assert
    expect(amounts("Protein")).toEqual([UNKNOWN, UNKNOWN]);
    expect(tiles()).toEqual([UNKNOWN, UNKNOWN, UNKNOWN, UNKNOWN]);
    expect(barSegments()).toEqual(["30", "40", "30"]);

    // act
    await enter(user, caloriesField(), "2160");

    // assert
    expect(amounts("Protein")).toEqual(["162g", UNKNOWN]);
    expect(tiles()).toEqual(["2,160", "162g", "216g", "72g"]);
  });

  it("announces the difference when she leaves a field", async () => {
    // arrange
    const { user } = renderPage({ dailyCalories: 2160 });
    await user.clear(shareField("Protein"));
    await user.type(shareField("Protein"), "25");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    // act
    await user.tab();

    // assert
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "5 % left to assign",
      ),
    );

    // act
    await enter(user, shareField("Carbs"), "45");

    // assert
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Shares add up to 100 %.",
      ),
    );
  });

  it("draws no segment for a share of 0", async () => {
    // arrange
    const { user } = renderPage({ dailyCalories: 2160 });

    // act
    await enter(user, shareField("Carbs"), "0");
    await enter(user, shareField("Protein"), "70");

    // assert
    expect(barSegments()).toEqual(["70", "30"]);
    expect(amounts("Carbs")).toEqual(["0g", "0.00"]);
  });
});

describe("the target warnings", () => {
  it("warns for each reason and still lets her edit", () => {
    // arrange, act
    renderPage({
      facts: {
        ageYears: 17,
        healthFlags: {
          chronicCondition: true,
          chronicMedication: true,
          pregnant: true,
          postpartum: true,
          breastfeeding: true,
        },
      },
      dailyCalories: 1440,
    });

    // assert
    expect(
      within(screen.getByRole("list", { name: "Warnings" }))
        .getAllByRole("listitem")
        .map((warning) => warning.textContent),
    ).toEqual([
      "Chronic condition reported at onboarding.",
      "Chronic medication reported at onboarding.",
      "Pregnancy reported at onboarding.",
      "Postpartum period reported at onboarding.",
      "Breastfeeding reported at onboarding.",
      "Mara is under 18.",
      "Daily calories are 145 kcal below the resting rate.",
    ]);
    expect(adjustmentField()).toBeEnabled();
    expect(caloriesField()).toBeEnabled();
  });

  it("announces a warning that appears and one that goes", async () => {
    // arrange
    const { user } = renderPage();
    expect(
      screen.queryByRole("list", { name: "Warnings" }),
    ).not.toBeInTheDocument();

    // act
    await enter(user, caloriesField(), "1400");

    // assert
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Daily calories are 100 kcal below the resting rate.",
      ),
    );

    // act
    await enter(user, caloriesField(), "1500");

    // assert
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Warning cleared."),
    );
    expect(
      screen.queryByRole("list", { name: "Warnings" }),
    ).not.toBeInTheDocument();
  });
});
