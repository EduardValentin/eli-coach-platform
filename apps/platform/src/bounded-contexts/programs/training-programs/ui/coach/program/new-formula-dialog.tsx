import { ResponsiveSheetDialog } from "~/shared/design-system/layout";
import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type RefObject,
} from "react";

import type { OwnFormulaView } from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import type { OwnFormulaNumbers } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { FormulaForm } from "./formula-form";
import { useFormulaSave } from "./use-formula-request";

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

function NewFormula({
  client,
  nameRef,
  onClose,
  onDismissalChange,
  onSavedAndUsed,
  previewOf,
}: NewFormulaProps) {
  const { create, failure, pending, problems } = useFormulaSave((formula) => {
    onSavedAndUsed(formula);
    onClose();
  });

  useEffect(() => {
    onDismissalChange(pending ? "locked" : "allowed");

    return () => onDismissalChange("allowed");
  }, [pending, onDismissalChange]);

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
      save={create}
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
