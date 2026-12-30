import type { OwnFormulaReference, OwnFormulasPort } from "./own-formulas-port";
import type { ProgramIncidentsPort } from "./program-incidents-port";

export type DeleteOwnFormulaResult =
  { status: "deleted" } | { status: "not-found" } | { status: "failed" };

type DeleteOwnFormulaUseCaseOptions = {
  ownFormulasPort: Pick<OwnFormulasPort, "remove">;
  programIncidentsPort: Pick<
    ProgramIncidentsPort,
    "ownFormulaDeleted" | "ownFormulaDeletionFailed"
  >;
};

export class DeleteOwnFormulaUseCase {
  constructor(private readonly options: DeleteOwnFormulaUseCaseOptions) {}

  async execute(
    reference: OwnFormulaReference,
  ): Promise<DeleteOwnFormulaResult> {
    const { ownFormulasPort, programIncidentsPort } = this.options;
    const { formulaId } = reference;

    try {
      if ((await ownFormulasPort.remove(reference)) === "missing") {
        return { status: "not-found" };
      }

      programIncidentsPort.ownFormulaDeleted({ formulaId });

      return { status: "deleted" };
    } catch (error) {
      programIncidentsPort.ownFormulaDeletionFailed({ formulaId, error });

      return { status: "failed" };
    }
  }
}
