import type {
  OwnFormulaDraft,
  OwnFormulaDraftInput,
} from "./own-formula-draft";

export type OwnFormulaSnapshot = OwnFormulaDraftInput & {
  id: string;
  ownerAccountId: string;
  createdAt: Date;
  updatedAt: Date;
};

type AddedOwnFormulaInput = {
  id: string;
  ownerAccountId: string;
  draft: OwnFormulaDraft;
  at: Date;
};

export class OwnFormula {
  private constructor(private readonly snapshot: OwnFormulaSnapshot) {}

  static added(input: AddedOwnFormulaInput): OwnFormula {
    return new OwnFormula({
      id: input.id,
      ownerAccountId: input.ownerAccountId,
      ...input.draft.toSnapshot(),
      createdAt: input.at,
      updatedAt: input.at,
    });
  }

  static reconstitute(snapshot: OwnFormulaSnapshot): OwnFormula {
    return new OwnFormula({ ...snapshot });
  }

  get id(): string {
    return this.snapshot.id;
  }

  get name(): string {
    return this.snapshot.name;
  }

  revised(draft: OwnFormulaDraft, at: Date): OwnFormula {
    return new OwnFormula({
      ...this.snapshot,
      ...draft.toSnapshot(),
      updatedAt: at,
    });
  }

  toSnapshot(): OwnFormulaSnapshot {
    return { ...this.snapshot };
  }
}
