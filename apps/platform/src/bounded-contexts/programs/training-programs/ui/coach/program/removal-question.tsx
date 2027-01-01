import { useId } from "react";

import { Button } from "~/shared/design-system/primitives";

type RemovalQuestionProps = {
  question: string;
  consequence: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Asked in the row of what would be removed, in place of a dialog over the panel. */
export function RemovalQuestion({
  question,
  consequence,
  confirmLabel,
  onConfirm,
  onCancel,
}: RemovalQuestionProps) {
  const questionId = useId();
  const consequenceId = useId();

  return (
    <div
      aria-describedby={consequenceId}
      aria-labelledby={questionId}
      className="rounded-control border border-border-default bg-surface-quiet p-4"
      role="group"
    >
      <p
        className="text-sm font-semibold wrap-anywhere text-text-primary"
        id={questionId}
      >
        {question}
      </p>
      <p className="mt-1 text-sm text-text-secondary" id={consequenceId}>
        {consequence}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          onClick={onConfirm}
          size="sm"
          variant="destructive"
          width="full-below-sm"
        >
          {confirmLabel}
        </Button>
        <Button
          data-cancel-removal
          onClick={onCancel}
          size="sm"
          variant="outline"
          width="full-below-sm"
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
