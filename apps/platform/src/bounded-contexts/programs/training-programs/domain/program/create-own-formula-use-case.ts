import type { ClockPort } from "../clock-port";
import { OwnFormula } from "./own-formula";
import {
  OwnFormulaDraft,
  type OwnFormulaDraftInput,
  type OwnFormulaDraftProblems,
} from "./own-formula-draft";
import type { OwnFormulaIdsPort } from "./own-formula-ids-port";
import type { OwnFormulasPort } from "./own-formulas-port";
import type { ProgramIncidentsPort } from "./program-incidents-port";

type CreateOwnFormulaCommand = {
  ownerAccountId: string;
  draft: OwnFormulaDraftInput;
};

export type CreateOwnFormulaResult =
  | { status: "created"; formula: OwnFormula }
  | { status: "invalid"; problems: OwnFormulaDraftProblems }
  | { status: "failed" };

type CreateOwnFormulaUseCaseOptions = {
  ownFormulasPort: Pick<OwnFormulasPort, "list" | "add">;
  ownFormulaIdsPort: OwnFormulaIdsPort;
  clockPort: ClockPort;
  programIncidentsPort: Pick<
    ProgramIncidentsPort,
    "ownFormulaSaved" | "ownFormulaCreationFailed"
  >;
};

export class CreateOwnFormulaUseCase {
  constructor(private readonly options: CreateOwnFormulaUseCaseOptions) {}

  async execute(
    command: CreateOwnFormulaCommand,
  ): Promise<CreateOwnFormulaResult> {
    try {
      return await this.create(command);
    } catch (error) {
      this.options.programIncidentsPort.ownFormulaCreationFailed({ error });

      return { status: "failed" };
    }
  }

  private async create({
    ownerAccountId,
    draft: input,
  }: CreateOwnFormulaCommand): Promise<CreateOwnFormulaResult> {
    const {
      ownFormulasPort,
      ownFormulaIdsPort,
      clockPort,
      programIncidentsPort,
    } = this.options;
    const formulas = await ownFormulasPort.list(ownerAccountId);
    const draft = OwnFormulaDraft.from(input, {
      otherNames: formulas.map(({ name }) => name),
    });

    if (draft.status === "invalid") return draft;

    const formula = OwnFormula.added({
      id: ownFormulaIdsPort.generate(),
      ownerAccountId,
      draft: draft.draft,
      at: clockPort.now(),
    });

    if ((await ownFormulasPort.add(formula)) === "name-taken") {
      return { status: "invalid", problems: { name: "taken" } };
    }

    programIncidentsPort.ownFormulaSaved({ formulaId: formula.id });

    return { status: "created", formula };
  }
}
