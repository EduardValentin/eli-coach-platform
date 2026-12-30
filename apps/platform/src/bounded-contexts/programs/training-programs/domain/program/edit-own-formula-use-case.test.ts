import { describe, expect, it, vi } from "vitest";

import { EditOwnFormulaUseCase } from "./edit-own-formula-use-case";
import { OwnFormula } from "./own-formula";
import type { OwnFormulaReplacement } from "./own-formulas-port";
import type { ProgramIncidentsPort } from "./program-incidents-port";

const CREATED_AT = new Date("2026-12-29T09:00:00.000Z");
const NOW = new Date("2026-12-30T09:00:00.000Z");
const COACH_ACCOUNT_ID = "coach-account-1";
const OTHER_COACH_ACCOUNT_ID = "coach-account-2";

const STRENGTH_CLIENTS = OwnFormula.reconstitute({
  id: "formula-1",
  ownerAccountId: COACH_ACCOUNT_ID,
  name: "strength clients",
  weightMultiplier: 10,
  heightMultiplier: 6.25,
  ageMultiplier: -4,
  constant: 0,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
});

const ENDURANCE_CLIENTS = OwnFormula.reconstitute({
  ...STRENGTH_CLIENTS.toSnapshot(),
  id: "formula-2",
  name: "Endurance clients",
});

const OTHER_COACHS_FORMULA = OwnFormula.reconstitute({
  ...STRENGTH_CLIENTS.toSnapshot(),
  id: "formula-3",
  ownerAccountId: OTHER_COACH_ACCOUNT_ID,
  name: "Runners",
});

const REVISED = {
  name: " Lifters ",
  weightMultiplier: 11.5,
  heightMultiplier: 6,
  ageMultiplier: -5,
  constant: -100,
};

function createUseCase() {
  const ownFormulas = {
    list: vi.fn(async (ownerAccountId: string) =>
      [STRENGTH_CLIENTS, ENDURANCE_CLIENTS, OTHER_COACHS_FORMULA].filter(
        (formula) => formula.toSnapshot().ownerAccountId === ownerAccountId,
      ),
    ),
    replace: vi.fn(async (): Promise<OwnFormulaReplacement> => "replaced"),
  };
  const incidents = {
    ownFormulaSaved: vi.fn(),
    ownFormulaEditFailed: vi.fn(),
  } satisfies Pick<
    ProgramIncidentsPort,
    "ownFormulaSaved" | "ownFormulaEditFailed"
  >;
  const editOwnFormulaUseCase = new EditOwnFormulaUseCase({
    ownFormulasPort: ownFormulas,
    clockPort: { now: () => NOW },
    programIncidentsPort: incidents,
  });

  return { editOwnFormulaUseCase, ownFormulas, incidents };
}

describe("EditOwnFormulaUseCase", () => {
  it("replaces her formula's name and numbers, updated now, and reports it saved by its id only", async () => {
    // arrange
    const { editOwnFormulaUseCase, ownFormulas, incidents } = createUseCase();

    // act
    const result = await editOwnFormulaUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      formulaId: "formula-1",
      draft: REVISED,
    });

    // assert
    const edited = OwnFormula.reconstitute({
      id: "formula-1",
      ownerAccountId: COACH_ACCOUNT_ID,
      ...REVISED,
      name: "Lifters",
      createdAt: CREATED_AT,
      updatedAt: NOW,
    });
    expect(result).toEqual({ status: "edited", formula: edited });
    expect(ownFormulas.replace).toHaveBeenCalledExactlyOnceWith(edited);
    expect(incidents.ownFormulaSaved).toHaveBeenCalledExactlyOnceWith({
      formulaId: "formula-1",
    });
  });

  it("renames a formula only in letter case", async () => {
    // arrange
    const { editOwnFormulaUseCase } = createUseCase();

    // act
    const result = await editOwnFormulaUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      formulaId: "formula-1",
      draft: { ...REVISED, name: "Strength clients" },
    });

    // assert
    expect(result.status).toBe("edited");
  });

  it("refuses a name another of her formulas has, writing and reporting nothing", async () => {
    // arrange
    const { editOwnFormulaUseCase, ownFormulas, incidents } = createUseCase();

    // act
    const result = await editOwnFormulaUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      formulaId: "formula-1",
      draft: { ...REVISED, name: "endurance clients" },
    });

    // assert
    expect(result).toEqual({ status: "invalid", problems: { name: "taken" } });
    expect(ownFormulas.replace).not.toHaveBeenCalled();
    expect(incidents.ownFormulaSaved).not.toHaveBeenCalled();
    expect(incidents.ownFormulaEditFailed).not.toHaveBeenCalled();
  });

  it.each([
    ["an unknown formula", "formula-9"],
    ["another coach's formula", "formula-3"],
  ])("finds nothing to edit for %s", async (_case, formulaId) => {
    // arrange
    const { editOwnFormulaUseCase, ownFormulas, incidents } = createUseCase();

    // act
    const result = await editOwnFormulaUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      formulaId,
      draft: REVISED,
    });

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(ownFormulas.replace).not.toHaveBeenCalled();
    expect(incidents.ownFormulaSaved).not.toHaveBeenCalled();
  });

  it.each([
    ["name-taken", { status: "invalid", problems: { name: "taken" } }],
    ["missing", { status: "not-found" }],
  ] as const)(
    "answers a formula found %s meanwhile, reporting nothing",
    async (replacement, expected) => {
      // arrange
      const { editOwnFormulaUseCase, ownFormulas, incidents } = createUseCase();
      ownFormulas.replace.mockResolvedValueOnce(replacement);

      // act
      const result = await editOwnFormulaUseCase.execute({
        ownerAccountId: COACH_ACCOUNT_ID,
        formulaId: "formula-1",
        draft: REVISED,
      });

      // assert
      expect(result).toEqual(expected);
      expect(incidents.ownFormulaSaved).not.toHaveBeenCalled();
      expect(incidents.ownFormulaEditFailed).not.toHaveBeenCalled();
    },
  );

  it("reports a failed write with the formula's id and answers that the edit failed", async () => {
    // arrange
    const failure = new Error("connection terminated");
    const { editOwnFormulaUseCase, ownFormulas, incidents } = createUseCase();
    ownFormulas.replace.mockRejectedValueOnce(failure);

    // act
    const result = await editOwnFormulaUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      formulaId: "formula-1",
      draft: REVISED,
    });

    // assert
    expect(result).toEqual({ status: "failed" });
    expect(incidents.ownFormulaEditFailed).toHaveBeenCalledExactlyOnceWith({
      formulaId: "formula-1",
      error: failure,
    });
    expect(incidents.ownFormulaSaved).not.toHaveBeenCalled();
  });
});
