import type { ClientGender } from "./client-identity-port";
import {
  OWN_FORMULA_NUMBER_KEYS,
  OwnFormulaRules,
  type OwnFormulaNumbers,
} from "./own-formula-rules";

export const ACTIVITY_LEVELS = [
  "Mostly sitting",
  "Lightly active",
  "Active",
  "Very active",
] as const;
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  "Mostly sitting": 1.2,
  "Lightly active": 1.375,
  Active: 1.55,
  "Very active": 1.725,
};

export const FORMULA_VERSIONS = ["female", "male"] as const;
export type FormulaVersion = (typeof FORMULA_VERSIONS)[number];

export const MACROS = ["protein", "carbs", "fat"] as const;
export type Macro = (typeof MACROS)[number];
export type MacroShares = Record<Macro, number>;

export type TargetFacts = {
  weightKg: number | null;
  heightCm: number | null;
  ageYears: number;
};

export type ClientTargetFacts = TargetFacts & {
  gender: ClientGender;
  activityLevel: ActivityLevel | null;
};

/** The version's own copy, so a later change to the saved formula never moves its numbers. */
export type OwnFormulaCopy = OwnFormulaNumbers & {
  formulaId: string;
  name: string;
};

export type DailyTargets = {
  facts: TargetFacts;
  formulaVersion: FormulaVersion | null;
  /** Absent when the recommended formula is used. */
  ownFormula?: OwnFormulaCopy;
  restingRateKcal: number | null;
  activityLevel: ActivityLevel | null;
  maintenanceKcal: number | null;
  /** Below maintenance is negative. */
  adjustmentPercent: number | null;
  dailyCalories: number | null;
  macroShares: MacroShares;
};

export type MacroAmount = { grams: number | null; gramsPerKg: number | null };

export type MissingFact = "weight" | "height";

type Target = Pick<DailyTargets, "adjustmentPercent" | "dailyCalories">;

type FormulaInputs = Pick<DailyTargets, "facts" | "formulaVersion">;

const FORMULA_VERSION_KCAL: Record<FormulaVersion, number> = {
  female: -161,
  male: 5,
};
const KCAL_PER_GRAM: Record<Macro, number> = { protein: 4, carbs: 4, fat: 9 };
const STARTING_MACRO_SHARES: MacroShares = { protein: 30, carbs: 40, fat: 30 };
const MOST_DAILY_CALORIES = 9999;
const NO_TARGET: Target = { adjustmentPercent: null, dailyCalories: null };

export class DailyTargetsCalculation {
  constructor(private readonly client: ClientTargetFacts) {}

  /** A saved target stays as saved until a fact it lacked is known; a new weight alone never moves it. */
  shown(stored: DailyTargets | undefined): DailyTargets {
    if (stored && DailyTargetsCalculation.isComplete(stored.facts)) {
      return stored;
    }

    return this.workedOut(stored ?? this.unset());
  }

  withActivity(
    targets: DailyTargets,
    activityLevel: ActivityLevel,
  ): DailyTargets {
    return this.workedOut({ ...targets, activityLevel });
  }

  withFormulaVersion(
    targets: DailyTargets,
    version: FormulaVersion,
  ): DailyTargets {
    return this.workedOut({ ...targets, formulaVersion: version });
  }

  /** Not limited to figures above zero, so a refused formula can be shown with what it gives. */
  ownRestingRateFor(
    targets: DailyTargets,
    numbers: OwnFormulaNumbers,
  ): number | null {
    return DailyTargetsCalculation.ownRestingRateOf(
      this.factsFor(targets),
      numbers,
    );
  }

  withOwnFormula(targets: DailyTargets, formula: OwnFormulaCopy): DailyTargets {
    return this.workedOut({ ...targets, ownFormula: formula });
  }

  withRecommendedFormula(targets: DailyTargets): DailyTargets {
    const recommended = { ...targets };
    delete recommended.ownFormula;

    return this.workedOut(recommended);
  }

  /** Only the weight moves: the height, the age and the formula version stay as saved, whatever her record says now. */
  withWeight(targets: DailyTargets, weightKg: number): DailyTargets {
    return this.workedOut(targets, {
      facts: { ...targets.facts, weightKg },
      formulaVersion: targets.formulaVersion,
    });
  }

  withAdjustment(targets: DailyTargets, percent: number | null): DailyTargets {
    const target: Target =
      percent === null
        ? NO_TARGET
        : {
            adjustmentPercent:
              DailyTargetsCalculation.withoutMinusZero(percent),
            dailyCalories: null,
          };
    const adjusted = this.workedOut({ ...targets, ...target });

    return percent !== null && adjusted.maintenanceKcal === null
      ? targets
      : adjusted;
  }

  allowsAdjustment(targets: DailyTargets, percent: number): boolean {
    const { maintenanceKcal, dailyCalories } = this.withAdjustment(
      targets,
      percent,
    );

    return (
      maintenanceKcal !== null &&
      dailyCalories !== null &&
      DailyTargetsCalculation.allowsDailyCalories(dailyCalories)
    );
  }

  withDailyCalories(targets: DailyTargets, kcal: number | null): DailyTargets {
    const target: Target =
      kcal === null
        ? NO_TARGET
        : { adjustmentPercent: null, dailyCalories: kcal };

    return this.workedOut({ ...targets, ...target });
  }

  static withMacroShares(
    targets: DailyTargets,
    shares: MacroShares,
  ): DailyTargets {
    return { ...targets, macroShares: shares };
  }

  static amountsOf(targets: DailyTargets): Record<Macro, MacroAmount> {
    return {
      protein: DailyTargetsCalculation.amountOf(targets, "protein"),
      carbs: DailyTargetsCalculation.amountOf(targets, "carbs"),
      fat: DailyTargetsCalculation.amountOf(targets, "fat"),
    };
  }

  static gramsAt(calories: number, shares: MacroShares): Record<Macro, number> {
    const gramsOf = (macro: Macro) =>
      DailyTargetsCalculation.rounded(
        (calories * shares[macro]) / 100 / KCAL_PER_GRAM[macro],
      );

    return {
      protein: gramsOf("protein"),
      carbs: gramsOf("carbs"),
      fat: gramsOf("fat"),
    };
  }

  static missingFactsOf(facts: TargetFacts): MissingFact[] {
    const missing: MissingFact[] = [];

    if (facts.weightKg === null) missing.push("weight");
    if (facts.heightCm === null) missing.push("height");

    return missing;
  }

  static ownRestingRateOf(
    { weightKg, heightCm, ageYears }: TargetFacts,
    numbers: OwnFormulaNumbers,
  ): number | null {
    if (weightKg === null || heightCm === null) {
      return null;
    }

    return DailyTargetsCalculation.rounded(
      numbers.weightMultiplier * weightKg +
        numbers.heightMultiplier * heightCm +
        numbers.ageMultiplier * ageYears +
        numbers.constant,
    );
  }

  static allowsDailyCalories(kcal: number): boolean {
    return Number.isInteger(kcal) && kcal >= 1 && kcal <= MOST_DAILY_CALORIES;
  }

  static isMacroSplit(shares: MacroShares): boolean {
    return (
      MACROS.every(
        (macro) => Number.isInteger(shares[macro]) && shares[macro] >= 0,
      ) && MACROS.reduce((sum, macro) => sum + shares[macro], 0) === 100
    );
  }

  static isWellFormed(targets: DailyTargets): boolean {
    const {
      facts,
      ownFormula,
      restingRateKcal,
      maintenanceKcal,
      dailyCalories,
    } = targets;

    return (
      DailyTargetsCalculation.areFactsWellFormed(facts) &&
      (ownFormula === undefined ||
        DailyTargetsCalculation.isOwnFormulaWellFormed(ownFormula)) &&
      restingRateKcal === DailyTargetsCalculation.restingRateOf(targets) &&
      maintenanceKcal ===
        DailyTargetsCalculation.maintenanceOf(
          restingRateKcal,
          targets.activityLevel,
        ) &&
      (dailyCalories === null ||
        DailyTargetsCalculation.allowsDailyCalories(dailyCalories)) &&
      DailyTargetsCalculation.percentFollows(targets) &&
      DailyTargetsCalculation.isMacroSplit(targets.macroShares)
    );
  }

  private unset(): DailyTargets {
    return {
      facts: this.latestFacts(),
      formulaVersion: null,
      restingRateKcal: null,
      activityLevel: this.client.activityLevel,
      maintenanceKcal: null,
      ...NO_TARGET,
      macroShares: { ...STARTING_MACRO_SHARES },
    };
  }

  private workedOut(
    targets: DailyTargets,
    { facts, formulaVersion }: FormulaInputs = this.fromHerRecord(targets),
  ): DailyTargets {
    const restingRateKcal = DailyTargetsCalculation.restingRateOf({
      facts,
      formulaVersion,
      ownFormula: targets.ownFormula,
    });
    const maintenanceKcal = DailyTargetsCalculation.maintenanceOf(
      restingRateKcal,
      targets.activityLevel,
    );

    return {
      ...targets,
      facts,
      formulaVersion,
      restingRateKcal,
      maintenanceKcal,
      ...DailyTargetsCalculation.targetAt(maintenanceKcal, targets),
    };
  }

  private fromHerRecord(targets: DailyTargets): FormulaInputs {
    return {
      facts: this.factsFor(targets),
      formulaVersion:
        this.client.gender === "prefer_not_to_say"
          ? targets.formulaVersion
          : this.client.gender,
    };
  }

  private factsFor(targets: DailyTargets): TargetFacts {
    const latest = this.latestFacts();
    const keepsSaved =
      !DailyTargetsCalculation.isComplete(latest) &&
      DailyTargetsCalculation.isComplete(targets.facts);

    return keepsSaved ? targets.facts : latest;
  }

  private latestFacts(): TargetFacts {
    const { weightKg, heightCm, ageYears } = this.client;

    return { weightKg, heightCm, ageYears };
  }

  private static targetAt(
    maintenanceKcal: number | null,
    { adjustmentPercent, dailyCalories }: Target,
  ): Target {
    if (maintenanceKcal === null) {
      return { adjustmentPercent: null, dailyCalories };
    }

    if (adjustmentPercent !== null) {
      const moved = DailyTargetsCalculation.caloriesAt(
        maintenanceKcal,
        adjustmentPercent,
      );

      if (
        dailyCalories === null ||
        DailyTargetsCalculation.allowsDailyCalories(moved)
      ) {
        return { adjustmentPercent, dailyCalories: moved };
      }
    }

    if (dailyCalories === null) {
      return NO_TARGET;
    }

    return {
      adjustmentPercent: DailyTargetsCalculation.percentAt(
        maintenanceKcal,
        dailyCalories,
      ),
      dailyCalories,
    };
  }

  private static restingRateOf({
    facts,
    formulaVersion,
    ownFormula,
  }: Pick<DailyTargets, "facts" | "formulaVersion" | "ownFormula">):
    number | null {
    if (ownFormula === undefined) {
      return DailyTargetsCalculation.recommendedRestingRateOf(
        facts,
        formulaVersion,
      );
    }

    const kcal = DailyTargetsCalculation.ownRestingRateOf(facts, ownFormula);

    return kcal !== null && kcal > 0 ? kcal : null;
  }

  private static recommendedRestingRateOf(
    { weightKg, heightCm, ageYears }: TargetFacts,
    version: FormulaVersion | null,
  ): number | null {
    if (weightKg === null || heightCm === null || version === null) {
      return null;
    }

    return DailyTargetsCalculation.rounded(
      10 * weightKg +
        6.25 * heightCm -
        5 * ageYears +
        FORMULA_VERSION_KCAL[version],
    );
  }

  private static maintenanceOf(
    restingRateKcal: number | null,
    activityLevel: ActivityLevel | null,
  ): number | null {
    if (restingRateKcal === null || activityLevel === null) {
      return null;
    }

    return DailyTargetsCalculation.rounded(
      restingRateKcal * ACTIVITY_FACTORS[activityLevel],
    );
  }

  private static caloriesAt(maintenanceKcal: number, percent: number): number {
    return DailyTargetsCalculation.rounded(
      maintenanceKcal * (1 + percent / 100),
    );
  }

  private static percentAt(
    maintenanceKcal: number,
    dailyCalories: number,
  ): number {
    return DailyTargetsCalculation.rounded(
      (dailyCalories / maintenanceKcal - 1) * 100,
      2,
    );
  }

  private static amountOf(targets: DailyTargets, macro: Macro): MacroAmount {
    const { dailyCalories, macroShares, facts } = targets;

    if (dailyCalories === null) {
      return { grams: null, gramsPerKg: null };
    }

    const grams = DailyTargetsCalculation.gramsAt(dailyCalories, macroShares)[
      macro
    ];

    return {
      grams,
      gramsPerKg:
        facts.weightKg === null
          ? null
          : DailyTargetsCalculation.rounded(grams / facts.weightKg, 2),
    };
  }

  /** On a high maintenance a percentage of two decimals is too coarse to give typed calories back, so either may follow from the other. */
  private static percentFollows({
    maintenanceKcal,
    adjustmentPercent,
    dailyCalories,
  }: DailyTargets): boolean {
    if (maintenanceKcal === null || dailyCalories === null) {
      return adjustmentPercent === null;
    }

    return (
      adjustmentPercent !== null &&
      (dailyCalories ===
        DailyTargetsCalculation.caloriesAt(
          maintenanceKcal,
          adjustmentPercent,
        ) ||
        adjustmentPercent ===
          DailyTargetsCalculation.percentAt(maintenanceKcal, dailyCalories))
    );
  }

  private static isComplete(facts: TargetFacts): boolean {
    return DailyTargetsCalculation.missingFactsOf(facts).length === 0;
  }

  private static areFactsWellFormed({
    weightKg,
    heightCm,
    ageYears,
  }: TargetFacts): boolean {
    return (
      (weightKg === null || weightKg > 0) &&
      (heightCm === null || heightCm > 0) &&
      Number.isInteger(ageYears) &&
      ageYears >= 0
    );
  }

  private static isOwnFormulaWellFormed(formula: OwnFormulaCopy): boolean {
    return (
      formula.name === formula.name.trim() &&
      OwnFormulaRules.nameProblemOf(formula.name) === undefined &&
      OWN_FORMULA_NUMBER_KEYS.every(
        (key) => OwnFormulaRules.numberProblemOf(formula[key]) === undefined,
      )
    );
  }

  private static rounded(value: number, decimals = 0): number {
    const scale = 10 ** decimals;

    return DailyTargetsCalculation.withoutMinusZero(
      Math.round(value * scale) / scale,
    );
  }

  /** A saved -0 reads back as 0, so it is never kept. */
  private static withoutMinusZero(value: number): number {
    return value === 0 ? 0 : value;
  }
}
