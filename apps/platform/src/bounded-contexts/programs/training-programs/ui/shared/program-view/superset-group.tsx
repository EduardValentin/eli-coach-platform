import { useId, type ReactNode } from "react";

import { cn, EYEBROW_CLASS } from "~/shared/design-system/lib";

import { useDocumentWording } from "./document-wording";
import { formatRest } from "./program-view";

export const GROUP_BRACKET_CLASS = "border-l-2 border-l-text-primary";

/** "Alternate C1 and C2. **Rest 1:15** after C2." */
export function SupersetDescription({
  labels,
  restSeconds,
}: {
  labels: readonly string[];
  restSeconds: number;
}) {
  const { superset } = useDocumentWording();
  const { before, rest, after } = superset.line(
    labels,
    formatRest(restSeconds),
  );

  return (
    <>
      {before}
      <strong className="font-semibold text-text-primary">{rest}</strong>
      {after}
    </>
  );
}

type SupersetGroupProps = {
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
};

export function SupersetGroup({
  description,
  action,
  children,
}: SupersetGroupProps) {
  const labelId = useId();

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p id={labelId} className={EYEBROW_CLASS}>
          Superset
        </p>
        {description && (
          <p className="text-sm text-text-secondary">{description}</p>
        )}
        {action && <div className="ml-auto">{action}</div>}
      </div>
      <ol
        aria-labelledby={labelId}
        className={cn(
          GROUP_BRACKET_CLASS,
          "grid gap-2 pl-3 @3xl:pl-5 [&>li+li]:border-t [&>li+li]:border-border-subtle [&>li+li]:pt-3",
        )}
      >
        {children}
      </ol>
    </div>
  );
}
