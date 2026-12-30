import {
  ResponsiveSheetDialog,
  SheetDialogActions,
  SheetDialogBody,
  SheetDialogFooter,
  SheetDialogHeader,
} from "~/shared/design-system/layout";
import {
  CAPTION_CLASS,
  cn,
  VALUE_CLASS,
  WIDGET_TITLE_CLASS,
} from "~/shared/design-system/lib";
import { Alert, Button } from "~/shared/design-system/primitives";
import { Pencil, Trash2 } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type RefObject,
} from "react";

import type { OwnFormulaView } from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import type { OwnFormulaNumbers } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { FormulaForm } from "./formula-form";
import { formulaInWords } from "./formula-numbers";
import { useFormulaRequest, useFormulaSave } from "./use-formula-request";

type Dismissal = NonNullable<
  ComponentProps<typeof ResponsiveSheetDialog>["dismissal"]
>;

/** The formula itself is kept, because one deleted elsewhere leaves the list while its problem is shown. */
type View =
  | { kind: "list" }
  | { kind: "editing"; formula: OwnFormulaView }
  | { kind: "deleting"; formula: OwnFormulaView };

type RowAction = "edit" | "delete";

type FocusTarget =
  | { on: "title" }
  | { on: "formula-name" }
  | { on: "cancel-deletion" }
  | { on: RowAction; formulaId: string };

type DeletionFailure = "failed" | "not-found";

type ManageFormulasDialogProps = {
  open: boolean;
  onClose: () => void;
  ownFormulas: OwnFormulaView[];
  previewOf: (numbers: OwnFormulaNumbers) => number | null;
  client: { name: string };
  returnFocusTo: RefObject<HTMLElement | null>;
};

const LIST: View = { kind: "list" };

const LIST_TITLE = "Manage formulas";
const EDIT_TITLE = "Edit formula";

const DELETION_FAILURES: Record<DeletionFailure, string> = {
  failed: "We couldn't delete the formula. Try again in a moment.",
  "not-found": "This formula no longer exists.",
};

function rowButtonKey(action: RowAction, formulaId: string): string {
  return `${action} ${formulaId}`;
}

/** The dialog takes this dismissal until the caller leaves it. */
function useDismissal(
  dismissal: Dismissal,
  onDismissalChange: (dismissal: Dismissal) => void,
) {
  useEffect(() => {
    onDismissalChange(dismissal);

    return () => onDismissalChange("allowed");
  }, [dismissal, onDismissalChange]);
}

function FormulaRow({
  formula,
  disabled,
  onAction,
  buttonRefOf,
}: {
  formula: OwnFormulaView;
  disabled: boolean;
  onAction: (action: RowAction) => void;
  buttonRefOf: (
    action: RowAction,
  ) => (button: HTMLButtonElement | null) => void;
}) {
  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className={cn(VALUE_CLASS, "wrap-anywhere")}>{formula.name}</p>
        <p className={CAPTION_CLASS}>{formulaInWords(formula)}</p>
      </div>
      <div className="flex gap-2">
        <Button
          aria-label={`Edit ${formula.name}`}
          disabled={disabled}
          onClick={() => onAction("edit")}
          ref={buttonRefOf("edit")}
          size="icon-sm"
          variant="ghost"
        >
          <Pencil aria-hidden="true" size={16} />
        </Button>
        <Button
          aria-label={`Delete ${formula.name}`}
          disabled={disabled}
          onClick={() => onAction("delete")}
          ref={buttonRefOf("delete")}
          size="icon-sm"
          variant="ghost"
        >
          <Trash2 aria-hidden="true" size={16} />
        </Button>
      </div>
    </li>
  );
}

function EditFormula({
  formula,
  client,
  nameRef,
  previewOf,
  onDismissalChange,
  onLeave,
}: {
  formula: OwnFormulaView;
  client: { name: string };
  nameRef: RefObject<HTMLInputElement | null>;
  previewOf: (numbers: OwnFormulaNumbers) => number | null;
  onDismissalChange: (dismissal: Dismissal) => void;
  onLeave: () => void;
}) {
  const { edit, failure, pending, problems } = useFormulaSave(onLeave);
  useDismissal(pending ? "locked" : "allowed", onDismissalChange);

  return (
    <FormulaForm
      client={client}
      failure={failure}
      initial={formula}
      nameRef={nameRef}
      onCancel={onLeave}
      pending={pending}
      previewOf={previewOf}
      problems={problems}
      refusal="none"
      save={(draft) => edit(formula.id, draft)}
      submitLabel="Save"
      title={EDIT_TITLE}
    />
  );
}

function DeleteQuestion({
  formula,
  cancelRef,
  onCancel,
  onDeleted,
  onDismissalChange,
}: {
  formula: OwnFormulaView;
  cancelRef: RefObject<HTMLButtonElement | null>;
  onCancel: () => void;
  onDeleted: () => void;
  onDismissalChange: (dismissal: Dismissal) => void;
}) {
  const questionId = useId();
  const [failure, setFailure] = useState<DeletionFailure | null>(null);
  const { pending, remove } = useFormulaRequest(({ status }) => {
    if (status === "deleted") {
      onDeleted();
    } else {
      setFailure(status === "not-found" ? "not-found" : "failed");
    }
  });
  useDismissal(pending ? "locked" : "allowed", onDismissalChange);

  function confirm() {
    if (pending) return;
    setFailure(null);
    remove(formula.id);
  }

  return (
    <div
      aria-labelledby={questionId}
      className="grid grid-cols-1 gap-4"
      role="group"
    >
      <p className={cn(WIDGET_TITLE_CLASS, "wrap-anywhere")} id={questionId}>
        {`Delete “${formula.name}”?`}
      </p>
      {failure && <Alert>{DELETION_FAILURES[failure]}</Alert>}
      <SheetDialogActions>
        <Button
          // Disabling the pressed button would drop keyboard focus out of the dialog.
          aria-busy={pending || undefined}
          aria-disabled={pending || undefined}
          onClick={confirm}
          size="sm"
          variant="destructive"
          width="full-below-sm"
        >
          {pending ? "Deleting…" : "Delete formula"}
        </Button>
        <Button
          disabled={pending}
          onClick={onCancel}
          ref={cancelRef}
          size="sm"
          variant="outline"
          width="full-below-sm"
        >
          Cancel
        </Button>
      </SheetDialogActions>
    </div>
  );
}

/** Her saved formulas, where she edits and deletes them; the client's draft is never touched. */
export function ManageFormulasDialog({
  open,
  onClose,
  ownFormulas,
  previewOf,
  client,
  returnFocusTo,
}: ManageFormulasDialogProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const cancelDeletionRef = useRef<HTMLButtonElement>(null);
  const rowButtons = useRef(new Map<string, HTMLButtonElement>());
  const focusAfterChange = useRef<FocusTarget | null>(null);
  const [view, setView] = useState<View>(LIST);
  const [dismissal, setDismissal] = useState<Dismissal>("allowed");
  const [shownOpen, setShownOpen] = useState(open);

  if (shownOpen !== open) {
    setShownOpen(open);
    if (open) setView(LIST);
  }

  useEffect(() => {
    const target = focusAfterChange.current;
    if (target === null) return;
    focusAfterChange.current = null;

    const elementAt = (): HTMLElement | null | undefined => {
      switch (target.on) {
        case "title":
          return titleRef.current;
        case "formula-name":
          return nameRef.current;
        case "cancel-deletion":
          return cancelDeletionRef.current;
        case "edit":
        case "delete":
          return rowButtons.current.get(
            rowButtonKey(target.on, target.formulaId),
          );
      }
    };
    (elementAt() ?? titleRef.current)?.focus();
  }, [view]);

  function show(next: View, focus: FocusTarget) {
    focusAfterChange.current = focus;
    setView(next);
  }

  function act(action: RowAction, formula: OwnFormulaView) {
    if (action === "edit") {
      show({ kind: "editing", formula }, { on: "formula-name" });
    } else {
      show({ kind: "deleting", formula }, { on: "cancel-deletion" });
    }
  }

  function returnToList(focus: FocusTarget) {
    if (ownFormulas.length === 0) {
      onClose();
    } else {
      show(LIST, focus);
    }
  }

  function cancelDeletion({ id }: OwnFormulaView) {
    returnToList({ on: "delete", formulaId: id });
  }

  // A finished save unlocks the dialog only after the list, and the focused Edit button, are back.
  const deletionPending = view.kind === "deleting" && dismissal === "locked";

  const buttonRefOf =
    (formulaId: string) =>
    (action: RowAction) =>
    (button: HTMLButtonElement | null) => {
      const key = rowButtonKey(action, formulaId);
      if (button) {
        rowButtons.current.set(key, button);
      } else {
        rowButtons.current.delete(key);
      }
    };

  return (
    <ResponsiveSheetDialog
      dismissal={dismissal}
      initialFocus={titleRef}
      onEscapeKeyDown={(event) => {
        if (view.kind !== "deleting") return;
        event.preventDefault();
        if (!deletionPending) cancelDeletion(view.formula);
      }}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      open={open}
      returnFocusTo={returnFocusTo}
      sheetClose="shown"
      title={view.kind === "editing" ? EDIT_TITLE : LIST_TITLE}
      width="form"
    >
      {view.kind === "editing" ? (
        <EditFormula
          client={client}
          formula={view.formula}
          nameRef={nameRef}
          onDismissalChange={setDismissal}
          onLeave={() =>
            returnToList({ on: "edit", formulaId: view.formula.id })
          }
          previewOf={previewOf}
        />
      ) : (
        <>
          <SheetDialogHeader title={LIST_TITLE} titleRef={titleRef} />
          {ownFormulas.length > 0 && (
            <SheetDialogBody>
              <ul className="divide-y divide-border-subtle">
                {ownFormulas.map((formula) => (
                  <FormulaRow
                    buttonRefOf={buttonRefOf(formula.id)}
                    disabled={deletionPending}
                    formula={formula}
                    key={formula.id}
                    onAction={(action) => act(action, formula)}
                  />
                ))}
              </ul>
            </SheetDialogBody>
          )}
          {view.kind === "deleting" && (
            <SheetDialogFooter>
              <DeleteQuestion
                cancelRef={cancelDeletionRef}
                formula={view.formula}
                key={view.formula.id}
                onCancel={() => cancelDeletion(view.formula)}
                onDeleted={() => returnToList({ on: "title" })}
                onDismissalChange={setDismissal}
              />
            </SheetDialogFooter>
          )}
        </>
      )}
    </ResponsiveSheetDialog>
  );
}
