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

import {
  DailyTargetsCalculation,
  NO_CALORIE_CHANGES,
  type CyclePhaseTargets,
  type DailyTargets,
  type PhaseCalorieChanges,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { stubBrowserApis } from "~test-support/program-session-harness";

import { DailyTargetsPage } from "./daily-targets";
import { EditorAnnouncerProvider } from "./editor-announcer";
import type { DraftView } from "./use-builder-state";

type Client = DraftView["client"];
type Facts = DraftView["nutritionFacts"];
type Cycle = DraftView["cycle"];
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

const NO_CYCLE: Cycle = {
  cycleMode: null,
  lastPeriodStart: null,
  cycleLengthDays: null,
  today: "2026-12-28",
};

const ADAPTED_CYCLE: Cycle = {
  ...NO_CYCLE,
  cycleMode: "adapted",
  lastPeriodStart: "2026-12-09",
  cycleLengthDays: 28,
};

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
  cycle?: Partial<Cycle>;
  calorieChanges?: Partial<PhaseCalorieChanges>;
};

function HeldPage({
  client,
  facts,
  cycle,
  initial,
  initialPhases,
  onChange,
  onCyclePhasesChange,
}: {
  client: Client;
  facts: Facts;
  cycle: Cycle;
  initial: DailyTargets | undefined;
  initialPhases: CyclePhaseTargets | undefined;
  onChange: (targets: DailyTargets) => void;
  onCyclePhasesChange: (cyclePhases: CyclePhaseTargets) => void;
}) {
  const [stored, setStored] = useState(initial);
  const [cyclePhases, setCyclePhases] = useState(initialPhases);

  return (
    <EditorAnnouncerProvider>
      <DailyTargetsPage
        client={client}
        cycle={cycle}
        cyclePhases={cyclePhases}
        facts={facts}
        onChange={(targets) => {
          onChange(targets);
          setStored(targets);
        }}
        onCyclePhasesChange={(next) => {
          onCyclePhasesChange(next);
          setCyclePhases(next);
        }}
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

function renderPage({
  gender = "female",
  facts: known = {},
  dailyCalories,
  stored,
  cycle = {},
  calorieChanges,
}: Arrangement = {}) {
  const client = { ...MARA, gender };
  const facts = { ...FACTS, ...known };
  const onChange = vi.fn<(targets: DailyTargets) => void>();
  const onCyclePhasesChange = vi.fn<(cyclePhases: CyclePhaseTargets) => void>();
  render(
    <HeldPage
      client={client}
      cycle={{ ...NO_CYCLE, ...cycle }}
      facts={facts}
      initial={
        dailyCalories === undefined
          ? stored
          : savedWith(client, facts, dailyCalories)
      }
      initialPhases={
        calorieChanges && {
          calorieChanges: { ...NO_CALORIE_CHANGES, ...calorieChanges },
        }
      }
      onChange={onChange}
      onCyclePhasesChange={onCyclePhasesChange}
    />,
  );

  return { onChange, onCyclePhasesChange, user: userEvent.setup() };
}

function adjustmentField(): HTMLElement {
  return screen.getByRole("textbox", { name: "Adjustment" });
}

function directionSelect(): HTMLElement {
  return screen.getByRole("combobox", { name: "Below or above maintenance" });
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
    expect(row("Formula")).toHaveTextContent("Mifflin-St Jeor (recommended)");
    expect(
      screen.queryByRole("combobox", { name: "Formula" }),
    ).not.toBeInTheDocument();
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

describe("the Cycle phases card", () => {
  const PHASES = ["Menstrual", "Follicular", "Ovulatory", "Luteal"] as const;
  type Phase = (typeof PHASES)[number];
  const RANGE_PROBLEM = "Enter a number that gives this phase 1 to 9,999 kcal.";
  const WHOLE_PROBLEM =
    "Enter whole calories to add or remove, such as 150 or -150.";
  const LAST_PERIOD_ACTION = "Last period · 9 Dec 2026 edit cycle details";

  function card(): HTMLElement {
    return screen.getByRole("region", { name: "Cycle phases" });
  }

  function phaseField(phase: Phase): HTMLElement {
    return within(card()).getByRole("textbox", {
      name: `${phase}, calories to add or remove`,
    });
  }

  function phaseItem(phase: Phase): HTMLElement {
    return phaseField(phase).closest("li") as HTMLElement;
  }

  function action(): HTMLElement {
    return within(card()).getByRole("button");
  }

  function expectOnlyTheAction(name: string) {
    expect(action()).toHaveAccessibleName(name);
    expect(within(card()).queryByRole("listitem")).not.toBeInTheDocument();
    expect(within(card()).queryByRole("textbox")).not.toBeInTheDocument();
    expect(card()).toHaveTextContent(new RegExp(`^Cycle phases${name}$`));
  }

  it("lists the four phases in order, each on the daily calories", () => {
    // arrange, act
    renderPage({ dailyCalories: 2160, cycle: ADAPTED_CYCLE });

    // assert
    const items = within(card()).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    PHASES.forEach((phase, index) => {
      expect(items[index]).toContainElement(phaseField(phase));
      expect(phaseField(phase)).toHaveValue("0");
      expect(items[index]).toHaveTextContent(`${phase} calories: 2,160 kcal`);
    });
    expect(action()).toHaveAccessibleName(LAST_PERIOD_ACTION);
  });

  it("adds calories to one phase and leaves the macros as they were", async () => {
    // arrange
    const { onChange, onCyclePhasesChange, user } = renderPage({
      dailyCalories: 2160,
      cycle: ADAPTED_CYCLE,
    });

    // act
    await enter(user, phaseField("Luteal"), "180");

    // assert
    expect(phaseField("Luteal")).toHaveValue("+180");
    expect(phaseItem("Luteal")).toHaveTextContent("2,340 kcal");
    expect(phaseItem("Menstrual")).toHaveTextContent("2,160 kcal");
    expect(onCyclePhasesChange.mock.calls).toEqual([
      [{ calorieChanges: { ...NO_CALORIE_CHANGES, luteal: 180 } }],
    ]);
    expect(onChange).not.toHaveBeenCalled();
    expect(shareField("Protein")).toHaveValue("30");
    expect(tiles()).toEqual(["2,160", "162g", "216g", "72g"]);
  });

  it("takes an emptied field as no change", async () => {
    // arrange
    const { onCyclePhasesChange, user } = renderPage({
      dailyCalories: 2160,
      cycle: ADAPTED_CYCLE,
      calorieChanges: { luteal: 180 },
    });

    // act
    await enter(user, phaseField("Luteal"), "");

    // assert
    expect(phaseField("Luteal")).toHaveValue("0");
    expect(phaseItem("Luteal")).toHaveTextContent("2,160 kcal");
    expect(onCyclePhasesChange).toHaveBeenCalledExactlyOnceWith({
      calorieChanges: NO_CALORIE_CHANGES,
    });
  });

  it.each([
    { text: "-2160", problem: RANGE_PROBLEM },
    { text: "abc", problem: WHOLE_PROBLEM },
  ])(
    "refuses $text in the field and reports nothing",
    async ({ text, problem }) => {
      // arrange
      const { onCyclePhasesChange, user } = renderPage({
        dailyCalories: 2160,
        cycle: ADAPTED_CYCLE,
      });

      // act
      await enter(user, phaseField("Luteal"), text);

      // assert
      expect(phaseField("Luteal")).toHaveValue(text);
      expect(phaseField("Luteal")).toBeInvalid();
      expect(phaseField("Luteal")).toHaveAccessibleDescription(
        `kcal ${problem}`,
      );
      expect(phaseItem("Luteal")).toHaveTextContent("2,160 kcal");
      expect(onCyclePhasesChange).not.toHaveBeenCalled();
    },
  );

  it("marks a phase that lower daily calories push out of range, until they rise again", async () => {
    // arrange
    const { onCyclePhasesChange, user } = renderPage({
      dailyCalories: 2160,
      cycle: ADAPTED_CYCLE,
      calorieChanges: { menstrual: -500 },
    });

    // act
    await enter(user, caloriesField(), "400");

    // assert
    expect(caloriesField()).toHaveValue("400");
    expect(phaseField("Menstrual")).toHaveValue("-500");
    expect(phaseField("Menstrual")).toHaveAccessibleDescription(
      `kcal ${RANGE_PROBLEM}`,
    );
    expect(phaseItem("Menstrual")).toHaveTextContent("Not known");
    expect(phaseItem("Follicular")).toHaveTextContent("400 kcal");
    expect(phaseField("Follicular")).toBeValid();

    // act
    await user.click(phaseField("Menstrual"));
    await enter(user, caloriesField(), "2160");

    // assert
    expect(phaseField("Menstrual")).toBeValid();
    expect(phaseItem("Menstrual")).toHaveTextContent("1,660 kcal");
    expect(screen.queryByText(RANGE_PROBLEM)).not.toBeInTheDocument();
    expect(onCyclePhasesChange).not.toHaveBeenCalled();
  });

  it("takes phase calories before there are daily calories", async () => {
    // arrange
    const { user } = renderPage({ cycle: ADAPTED_CYCLE });

    // act
    await enter(user, phaseField("Menstrual"), "-150");

    // assert
    expect(phaseField("Menstrual")).toHaveValue("-150");
    for (const phase of PHASES) {
      expect(phaseItem(phase)).toHaveTextContent("Not known");
      expect(phaseField(phase)).toBeValid();
    }
    expect(within(card()).queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    { who: "a male client", gender: "male", cycle: ADAPTED_CYCLE },
    {
      who: "general mode",
      gender: "female",
      cycle: { ...ADAPTED_CYCLE, cycleMode: "general" },
    },
    {
      who: "no mode",
      gender: "female",
      cycle: { ...ADAPTED_CYCLE, cycleMode: null },
    },
  ] as const)(
    "shows no card for $who, with or without phase calories",
    ({ gender, cycle }) => {
      for (const calorieChanges of [undefined, { luteal: 180 }]) {
        // arrange, act
        renderPage({ gender, cycle, calorieChanges, dailyCalories: 2160 });

        // assert
        expect(
          screen.queryByRole("region", { name: "Cycle phases" }),
        ).not.toBeInTheDocument();
        cleanup();
      }
    },
  );

  it.each([
    { unusable: { lastPeriodStart: null }, name: "Add last period" },
    { unusable: { cycleLengthDays: null }, name: "Add cycle length" },
    { unusable: { cycleLengthDays: 28.5 }, name: "Add cycle length" },
    {
      unusable: { lastPeriodStart: null, cycleLengthDays: null },
      name: "Add last period",
    },
  ])("offers only $name for $unusable", ({ unusable, name }) => {
    // arrange, act
    renderPage({
      dailyCalories: 2160,
      cycle: { ...ADAPTED_CYCLE, ...unusable },
      calorieChanges: { luteal: 180 },
    });

    // assert
    expectOnlyTheAction(name);
  });

  it("shows the phases once the missing last period is saved, with focus on the action", async () => {
    // arrange
    const { onCyclePhasesChange, user } = renderPage({
      dailyCalories: 2160,
      cycle: { ...ADAPTED_CYCLE, lastPeriodStart: null },
      calorieChanges: { luteal: 180 },
    });
    await user.click(action());
    const dialog = await screen.findByRole("dialog", { name: "Cycle details" });
    await user.click(
      within(dialog).getByRole("button", { name: "Last period started" }),
    );
    await user.click(screen.getByRole("button", { name: /December 9th/ }));

    // act
    await user.click(
      within(dialog).getByRole("button", { name: "Save changes" }),
    );

    // assert
    await waitFor(() => expect(action()).toHaveFocus());
    expect(action()).toHaveAccessibleName(LAST_PERIOD_ACTION);
    expect(within(card()).getAllByRole("listitem")).toHaveLength(4);
    expect(phaseField("Luteal")).toHaveValue("+180");
    expect(onCyclePhasesChange).toHaveBeenCalledExactlyOnceWith({
      calorieChanges: { ...NO_CALORIE_CHANGES, luteal: 180 },
      correctedCycle: { lastPeriodStart: "2026-12-09", cycleLengthDays: 28 },
    });
  });

  it("warns of a phase below the resting rate, and says when that is cleared", async () => {
    // arrange
    const warning = "Calories in the luteal phase are below the resting rate.";
    const { user } = renderPage({
      dailyCalories: 2160,
      cycle: ADAPTED_CYCLE,
    });

    // act
    await enter(user, phaseField("Luteal"), "-700");

    // assert
    expect(
      within(screen.getByRole("list", { name: "Warnings" })).getByText(warning),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(warning),
    );

    // act
    await enter(user, phaseField("Luteal"), "0");

    // assert
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Warning cleared."),
    );
    expect(
      screen.queryByRole("list", { name: "Warnings" }),
    ).not.toBeInTheDocument();
  });

  it("announces the warning again when another phase falls below the resting rate", async () => {
    // arrange
    const { user } = renderPage({
      dailyCalories: 2160,
      cycle: ADAPTED_CYCLE,
      calorieChanges: { luteal: -700 },
    });

    // act
    await enter(user, phaseField("Follicular"), "-700");

    // assert
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Calories in the follicular and luteal phases are below the resting rate.",
      ),
    );
  });

  it("says nothing while another phase stays below the resting rate", async () => {
    // arrange
    const { user } = renderPage({
      dailyCalories: 2160,
      cycle: ADAPTED_CYCLE,
      calorieChanges: { follicular: -700, luteal: -700 },
    });

    // act
    await enter(user, phaseField("Follicular"), "0");

    // assert
    expect(
      within(screen.getByRole("list", { name: "Warnings" })).getByText(
        "Calories in the luteal phase are below the resting rate.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).not.toHaveTextContent(
      /resting rate|Warning cleared/,
    );
  });

  it.each([
    { unused: "in general mode", cycle: { cycleMode: "general" } },
    { unused: "without a cycle length", cycle: { cycleLengthDays: null } },
  ] as const)("does not warn of phase calories $unused", ({ cycle }) => {
    // arrange, act
    renderPage({
      dailyCalories: 2160,
      cycle: { ...ADAPTED_CYCLE, ...cycle },
      calorieChanges: { luteal: -700 },
    });

    // assert
    expect(
      screen.queryByRole("list", { name: "Warnings" }),
    ).not.toBeInTheDocument();
  });
});
