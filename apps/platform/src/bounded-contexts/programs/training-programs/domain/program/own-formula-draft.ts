import {
  OWN_FORMULA_NUMBER_KEYS,
  OwnFormulaRules,
  type OwnFormulaNumberProblem,
  type OwnFormulaNumbers,
} from "./own-formula-rules";

export type OwnFormulaDraftInput = OwnFormulaNumbers & { name: string };

export type OwnFormulaDraftProblems = {
  name?: "missing" | "too-long" | "taken";
} & Partial<Record<keyof OwnFormulaNumbers, OwnFormulaNumberProblem>>;

type OwnFormulaDraftContext = { otherNames: readonly string[] };

type OwnFormulaDraftResult =
  | { status: "valid"; draft: OwnFormulaDraft }
  | { status: "invalid"; problems: OwnFormulaDraftProblems };

export class OwnFormulaDraft {
  private constructor(private readonly snapshot: OwnFormulaDraftInput) {}

  static from(
    input: OwnFormulaDraftInput,
    context: OwnFormulaDraftContext,
  ): OwnFormulaDraftResult {
    const draft = new OwnFormulaDraft({
      name: input.name.trim(),
      weightMultiplier: OwnFormulaDraft.unsignedZero(input.weightMultiplier),
      heightMultiplier: OwnFormulaDraft.unsignedZero(input.heightMultiplier),
      ageMultiplier: OwnFormulaDraft.unsignedZero(input.ageMultiplier),
      constant: OwnFormulaDraft.unsignedZero(input.constant),
    });
    const problems = draft.problemsIn(context);

    if (Object.keys(problems).length > 0) {
      return { status: "invalid", problems };
    }

    return { status: "valid", draft };
  }

  toSnapshot(): OwnFormulaDraftInput {
    return { ...this.snapshot };
  }

  private static unsignedZero(value: number): number {
    return value === 0 ? 0 : value;
  }

  private problemsIn(context: OwnFormulaDraftContext): OwnFormulaDraftProblems {
    const problems: OwnFormulaDraftProblems = {};
    const nameProblem = this.nameProblemAmong(context.otherNames);

    if (nameProblem) problems.name = nameProblem;

    for (const key of OWN_FORMULA_NUMBER_KEYS) {
      const numberProblem = OwnFormulaRules.numberProblemOf(this.snapshot[key]);

      if (numberProblem) problems[key] = numberProblem;
    }

    return problems;
  }

  private nameProblemAmong(
    otherNames: readonly string[],
  ): OwnFormulaDraftProblems["name"] {
    const problem = OwnFormulaRules.nameProblemOf(this.snapshot.name);

    if (problem) return problem;

    return this.isNameAmong(otherNames) ? "taken" : undefined;
  }

  private isNameAmong(otherNames: readonly string[]): boolean {
    const comparable = this.snapshot.name.toLowerCase();

    return otherNames.some(
      (otherName) => otherName.trim().toLowerCase() === comparable,
    );
  }
}
