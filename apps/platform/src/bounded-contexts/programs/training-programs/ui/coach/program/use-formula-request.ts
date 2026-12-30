import {
  startTransition,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { useFetcher, useRevalidator } from "react-router";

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

const STALE_PAGE_STATUSES: FormulaOutcome["status"][] = [
  "invalid",
  "not-found",
];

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
  const { data, state, submit } = useFetcher<unknown>();
  const { revalidate } = useRevalidator();
  const [pending, setPending] = useState(false);
  const settledAnswer = useRef<unknown>(undefined);

  const settle = useEffectEvent((outcome: FormulaOutcome) => {
    setPending(false);
    onSettled(outcome);
  });

  // The router reads the page again after a write that went through, but not
  // after a refusal, which comes from a change the page has not read. It shows
  // what it read in a transition, so the outcome joins that transition.
  const readAnswer = useEffectEvent((answer: unknown) => {
    const outcome = outcomeOf(answer);

    if (STALE_PAGE_STATUSES.includes(outcome.status)) {
      void revalidate().finally(() => startTransition(() => settle(outcome)));
    } else {
      settle(outcome);
    }
  });

  useEffect(() => {
    if (
      state !== "idle" ||
      data === undefined ||
      data === settledAnswer.current
    ) {
      return;
    }

    settledAnswer.current = data;
    readAnswer(data);
  }, [data, state]);

  const send = (...request: Parameters<typeof submit>) => {
    if (pending) return;

    setPending(true);
    void submit(...request);
  };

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
