import { ResponsiveSheetDialog } from "~/shared/design-system/layout";
import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type RefObject,
} from "react";

import type {
  OwnFormulaRequest,
  OwnFormulaView,
} from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import type {
  OwnFormulaDraftProblems,
  OwnFormulaNumbers,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { FormulaForm } from "./formula-form";
import { useFormulaRequest, type FormulaOutcome } from "./use-formula-request";

type Dismissal = NonNullable<
  ComponentProps<typeof ResponsiveSheetDialog>["dismissal"]
>;

type NewFormulaDialogProps = {
  open: boolean;
  onClose: () => void;
  onSavedAndUsed: (formula: OwnFormulaView) => void;
  previewOf: (numbers: OwnFormulaNumbers) => number | null;
  client: { name: string };
  returnFocusTo: RefObject<HTMLElement | null>;
};

type NewFormulaProps = Omit<NewFormulaDialogProps, "open" | "returnFocusTo"> & {
  nameRef: RefObject<HTMLInputElement | null>;
  onDismissalChange: (dismissal: Dismissal) => void;
};

const TITLE = "New formula";
const NO_PROBLEMS: OwnFormulaDraftProblems = {};

function NewFormula({
  client,
  nameRef,
  onClose,
  onDismissalChange,
  onSavedAndUsed,
  previewOf,
}: NewFormulaProps) {
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [failure, setFailure] = useState<"none" | "failed">("none");

  const { create, pending } = useFormulaRequest((outcome: FormulaOutcome) => {
    if (outcome.status === "saved") {
      onSavedAndUsed(outcome.formula);
      onClose();
    } else if (
      outcome.status === "invalid" &&
      Object.keys(outcome.problems).length > 0
    ) {
      setProblems(outcome.problems);
    } else {
      setFailure("failed");
    }
  });

  useEffect(() => {
    onDismissalChange(pending ? "locked" : "allowed");

    return () => onDismissalChange("allowed");
  }, [pending, onDismissalChange]);

  function save(draft: OwnFormulaRequest) {
    setProblems(NO_PROBLEMS);
    setFailure("none");
    create(draft);
  }

  return (
    <FormulaForm
      client={client}
      failure={failure}
      initial={null}
      nameRef={nameRef}
      onCancel={onClose}
      pending={pending}
      previewOf={previewOf}
      problems={problems}
      refusal="for-this-client"
      save={save}
      submitLabel="Save and use"
      title={TITLE}
    />
  );
}

export function NewFormulaDialog({
  open,
  onClose,
  returnFocusTo,
  ...formula
}: NewFormulaDialogProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const [dismissal, setDismissal] = useState<Dismissal>("allowed");

  return (
    <ResponsiveSheetDialog
      dismissal={dismissal}
      initialFocus={nameRef}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      open={open}
      returnFocusTo={returnFocusTo}
      sheetClose="shown"
      title={TITLE}
      width="form"
    >
      <NewFormula
        {...formula}
        nameRef={nameRef}
        onClose={onClose}
        onDismissalChange={setDismissal}
      />
    </ResponsiveSheetDialog>
  );
}
