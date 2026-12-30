import { describe, expect, it, vi } from "vitest";

import { DeleteOwnFormulaUseCase } from "./delete-own-formula-use-case";
import type { OwnFormulaRemoval } from "./own-formulas-port";
import type { ProgramIncidentsPort } from "./program-incidents-port";

const FORMULA_REFERENCE = {
  ownerAccountId: "coach-account-1",
  formulaId: "formula-1",
};

function createUseCase() {
  const ownFormulas = {
    remove: vi.fn(async (): Promise<OwnFormulaRemoval> => "removed"),
  };
  const incidents = {
    ownFormulaDeleted: vi.fn(),
    ownFormulaDeletionFailed: vi.fn(),
  } satisfies Pick<
    ProgramIncidentsPort,
    "ownFormulaDeleted" | "ownFormulaDeletionFailed"
  >;
  const deleteOwnFormulaUseCase = new DeleteOwnFormulaUseCase({
    ownFormulasPort: ownFormulas,
    programIncidentsPort: incidents,
  });

  return { deleteOwnFormulaUseCase, ownFormulas, incidents };
}

describe("DeleteOwnFormulaUseCase", () => {
  it("removes her formula and reports it deleted", async () => {
    // arrange
    const { deleteOwnFormulaUseCase, ownFormulas, incidents } = createUseCase();

    // act
    const result = await deleteOwnFormulaUseCase.execute(FORMULA_REFERENCE);

    // assert
    expect(result).toEqual({ status: "deleted" });
    expect(ownFormulas.remove).toHaveBeenCalledExactlyOnceWith(
      FORMULA_REFERENCE,
    );
    expect(incidents.ownFormulaDeleted).toHaveBeenCalledExactlyOnceWith({
      formulaId: "formula-1",
    });
  });

  it("finds nothing to delete when the formula is missing, reporting nothing", async () => {
    // arrange
    const { deleteOwnFormulaUseCase, ownFormulas, incidents } = createUseCase();
    ownFormulas.remove.mockResolvedValueOnce("missing");

    // act
    const result = await deleteOwnFormulaUseCase.execute(FORMULA_REFERENCE);

    // assert
    expect(result).toEqual({ status: "not-found" });
    expect(incidents.ownFormulaDeleted).not.toHaveBeenCalled();
    expect(incidents.ownFormulaDeletionFailed).not.toHaveBeenCalled();
  });

  it("reports a failed removal with the formula's id and answers that the deletion failed", async () => {
    // arrange
    const failure = new Error("connection terminated");
    const { deleteOwnFormulaUseCase, ownFormulas, incidents } = createUseCase();
    ownFormulas.remove.mockRejectedValueOnce(failure);

    // act
    const result = await deleteOwnFormulaUseCase.execute(FORMULA_REFERENCE);

    // assert
    expect(result).toEqual({ status: "failed" });
    expect(incidents.ownFormulaDeletionFailed).toHaveBeenCalledExactlyOnceWith({
      formulaId: "formula-1",
      error: failure,
    });
    expect(incidents.ownFormulaDeleted).not.toHaveBeenCalled();
  });
});
