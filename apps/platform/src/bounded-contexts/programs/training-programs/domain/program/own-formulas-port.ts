import type { OwnFormula } from "./own-formula";

export type OwnFormulaAddition = "added" | "name-taken";

export type OwnFormulaReplacement = "replaced" | "name-taken" | "missing";

export type OwnFormulaRemoval = "removed" | "missing";

export type OwnFormulaReference = {
  ownerAccountId: string;
  formulaId: string;
};

export interface OwnFormulasPort {
  /** Her formulas by name, A to Z ignoring case. */
  list(ownerAccountId: string): Promise<OwnFormula[]>;
  add(formula: OwnFormula): Promise<OwnFormulaAddition>;
  replace(formula: OwnFormula): Promise<OwnFormulaReplacement>;
  remove(reference: OwnFormulaReference): Promise<OwnFormulaRemoval>;
}
