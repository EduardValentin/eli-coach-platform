import { useSettledRequest } from "~/shared/design-system/lib";

import {
  ownFormulaDeletedAnswerSchema,
  ownFormulaNotFoundAnswerSchema,
  ownFormulaProblemsAnswerSchema,
  ownFormulaSavedAnswerSchema,
  type OwnFormulaRequest,
  type OwnFormulaView,
} from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import {
  ownFormulaPath,
  ownFormulasPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { OwnFormulaDraftProblems } from "~/bounded-contexts/programs/training-programs/public/program-editing";

export type FormulaOutcome =
  | { status: "saved"; formula: OwnFormulaView }
  | { status: "deleted" }
  | { status: "invalid"; problems: OwnFormulaDraftProblems }
  | { status: "not-found" }
  | { status: "failed" };

function outcomeOf(answer: unknown): FormulaOutcome {
  const saved = ownFormulaSavedAnswerSchema.safeParse(answer);
  if (saved.success) return saved.data;

  const deleted = ownFormulaDeletedAnswerSchema.safeParse(answer);
  if (deleted.success) return deleted.data;

  const invalid = ownFormulaProblemsAnswerSchema.safeParse(answer);
  if (invalid.success) {
    return { status: "invalid", problems: invalid.data.problems };
  }

  const notFound = ownFormulaNotFoundAnswerSchema.safeParse(answer);
  if (notFound.success) return notFound.data;

  return { status: "failed" };
}

export function useFormulaRequest(
  onSettled: (outcome: FormulaOutcome) => void,
) {
  const { pending, send } = useSettledRequest({
    outcomeOf,
    onSettled,
    staleStatuses: ["invalid", "not-found"],
  });

  return {
    pending,
    create: (draft: OwnFormulaRequest) =>
      send(draft, {
        action: ownFormulasPath(),
        encType: "application/json",
        method: "post",
      }),
    edit: (formulaId: string, draft: OwnFormulaRequest) =>
      send(draft, {
        action: ownFormulaPath(formulaId),
        encType: "application/json",
        method: "put",
      }),
    remove: (formulaId: string) =>
      send(null, { action: ownFormulaPath(formulaId), method: "delete" }),
  };
}
