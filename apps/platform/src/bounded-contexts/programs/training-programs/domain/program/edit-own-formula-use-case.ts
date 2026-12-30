import type { ClockPort } from "../clock-port";
import type { OwnFormula } from "./own-formula";
import {
  OwnFormulaDraft,
  type OwnFormulaDraftInput,
  type OwnFormulaDraftProblems,
} from "./own-formula-draft";
import type { OwnFormulaReference, OwnFormulasPort } from "./own-formulas-port";
import type { ProgramIncidentsPort } from "./program-incidents-port";

type EditOwnFormulaCommand = OwnFormulaReference & {
  draft: OwnFormulaDraftInput;
};

export type EditOwnFormulaResult =
  | { status: "edited"; formula: OwnFormula }
  | { status: "invalid"; problems: OwnFormulaDraftProblems }
  | { status: "not-found" }
  | { status: "failed" };

type EditOwnFormulaUseCaseOptions = {
  ownFormulasPort: Pick<OwnFormulasPort, "list" | "replace">;
  clockPort: ClockPort;
  programIncidentsPort: Pick<
    ProgramIncidentsPort,
    "ownFormulaSaved" | "ownFormulaEditFailed"
  >;
};

export class EditOwnFormulaUseCase {
  constructor(private readonly options: EditOwnFormulaUseCaseOptions) {}

  async execute(command: EditOwnFormulaCommand): Promise<EditOwnFormulaResult> {
    try {
      return await this.edit(command);
    } catch (error) {
      this.options.programIncidentsPort.ownFormulaEditFailed({
        formulaId: command.formulaId,
        error,
      });

      return { status: "failed" };
    }
  }

  private async edit({
    ownerAccountId,
    formulaId,
    draft: input,
  }: EditOwnFormulaCommand): Promise<EditOwnFormulaResult> {
    const { ownFormulasPort, clockPort, programIncidentsPort } = this.options;
    const formulas = await ownFormulasPort.list(ownerAccountId);
    const formula = formulas.find(({ id }) => id === formulaId);

    if (!formula) return { status: "not-found" };

    const draft = OwnFormulaDraft.from(input, {
      otherNames: formulas
        .filter(({ id }) => id !== formulaId)
        .map(({ name }) => name),
    });

    if (draft.status === "invalid") return draft;

    const edited = formula.revised(draft.draft, clockPort.now());
    const replacement = await ownFormulasPort.replace(edited);

    if (replacement === "missing") return { status: "not-found" };
    if (replacement === "name-taken") {
      return { status: "invalid", problems: { name: "taken" } };
    }

    programIncidentsPort.ownFormulaSaved({ formulaId });

    return { status: "edited", formula: edited };
  }
}
