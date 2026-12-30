import { describe, expect, it, vi } from "vitest";

import { CreateOwnFormulaUseCase } from "./create-own-formula-use-case";
import { OwnFormula } from "./own-formula";
import type { OwnFormulaAddition } from "./own-formulas-port";
import type { ProgramIncidentsPort } from "./program-incidents-port";

const STORED_AT = new Date("2026-12-29T09:00:00.000Z");
const NOW = new Date("2026-12-30T09:00:00.000Z");
const COACH_ACCOUNT_ID = "coach-account-1";

const NUMBERS = {
  weightMultiplier: 10,
  heightMultiplier: 6.25,
  ageMultiplier: -4,
  constant: 0,
};

const ENDURANCE_CLIENTS = OwnFormula.reconstitute({
  id: "formula-1",
  ownerAccountId: COACH_ACCOUNT_ID,
  name: "Endurance clients",
  ...NUMBERS,
  createdAt: STORED_AT,
  updatedAt: STORED_AT,
});

const STRENGTH_CLIENTS = { name: " Strength clients ", ...NUMBERS };

function createUseCase() {
  const ownFormulas = {
    list: vi.fn(async () => [ENDURANCE_CLIENTS]),
    add: vi.fn(async (): Promise<OwnFormulaAddition> => "added"),
  };
  const incidents = {
    ownFormulaSaved: vi.fn(),
    ownFormulaCreationFailed: vi.fn(),
  } satisfies Pick<
    ProgramIncidentsPort,
    "ownFormulaSaved" | "ownFormulaCreationFailed"
  >;
  const createOwnFormulaUseCase = new CreateOwnFormulaUseCase({
    ownFormulasPort: ownFormulas,
    ownFormulaIdsPort: { generate: () => "formula-2" },
    clockPort: { now: () => NOW },
    programIncidentsPort: incidents,
  });

  return { createOwnFormulaUseCase, ownFormulas, incidents };
}

describe("CreateOwnFormulaUseCase", () => {
  it("adds the formula to hers, created now, and reports it saved by its id only", async () => {
    // arrange
    const { createOwnFormulaUseCase, ownFormulas, incidents } = createUseCase();

    // act
    const result = await createOwnFormulaUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      draft: STRENGTH_CLIENTS,
    });

    // assert
    const created = OwnFormula.reconstitute({
      id: "formula-2",
      ownerAccountId: COACH_ACCOUNT_ID,
      name: "Strength clients",
      ...NUMBERS,
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(result).toEqual({ status: "created", formula: created });
    expect(ownFormulas.list).toHaveBeenCalledWith(COACH_ACCOUNT_ID);
    expect(ownFormulas.add).toHaveBeenCalledExactlyOnceWith(created);
    expect(incidents.ownFormulaSaved).toHaveBeenCalledExactlyOnceWith({
      formulaId: "formula-2",
    });
  });

  it.each([
    [
      "a name another of her formulas has",
      { ...STRENGTH_CLIENTS, name: "endurance clients" },
      { name: "taken" },
    ],
    [
      "a number out of range",
      { ...STRENGTH_CLIENTS, constant: 10_001 },
      { constant: "out-of-range" },
    ],
  ])(
    "refuses %s, writing and reporting nothing",
    async (_case, draft, problems) => {
      // arrange
      const { createOwnFormulaUseCase, ownFormulas, incidents } =
        createUseCase();

      // act
      const result = await createOwnFormulaUseCase.execute({
        ownerAccountId: COACH_ACCOUNT_ID,
        draft,
      });

      // assert
      expect(result).toEqual({ status: "invalid", problems });
      expect(ownFormulas.add).not.toHaveBeenCalled();
      expect(incidents.ownFormulaSaved).not.toHaveBeenCalled();
      expect(incidents.ownFormulaCreationFailed).not.toHaveBeenCalled();
    },
  );

  it("refuses the name when it is found taken meanwhile, reporting nothing", async () => {
    // arrange
    const { createOwnFormulaUseCase, ownFormulas, incidents } = createUseCase();
    ownFormulas.add.mockResolvedValueOnce("name-taken");

    // act
    const result = await createOwnFormulaUseCase.execute({
      ownerAccountId: COACH_ACCOUNT_ID,
      draft: STRENGTH_CLIENTS,
    });

    // assert
    expect(result).toEqual({ status: "invalid", problems: { name: "taken" } });
    expect(incidents.ownFormulaSaved).not.toHaveBeenCalled();
    expect(incidents.ownFormulaCreationFailed).not.toHaveBeenCalled();
  });

  it.each(["list", "add"] as const)(
    "reports a failed %s and answers that the creation failed",
    async (operation) => {
      // arrange
      const failure = new Error("connection terminated");
      const { createOwnFormulaUseCase, ownFormulas, incidents } =
        createUseCase();
      ownFormulas[operation].mockRejectedValueOnce(failure);

      // act
      const result = await createOwnFormulaUseCase.execute({
        ownerAccountId: COACH_ACCOUNT_ID,
        draft: STRENGTH_CLIENTS,
      });

      // assert
      expect(result).toEqual({ status: "failed" });
      expect(
        incidents.ownFormulaCreationFailed,
      ).toHaveBeenCalledExactlyOnceWith({ error: failure });
      expect(incidents.ownFormulaSaved).not.toHaveBeenCalled();
    },
  );
});
