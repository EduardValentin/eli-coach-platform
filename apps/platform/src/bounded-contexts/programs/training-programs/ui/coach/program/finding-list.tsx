import { cn, EYEBROW_CLASS } from "~/shared/design-system/lib";
import { ArrowRight } from "lucide-react";
import { useId, type ReactNode } from "react";

const FINDING_ROW_CLASS =
  "flex min-h-12 w-full items-center gap-3 py-3 text-left";

type FindingRowProps = {
  children: ReactNode;
  arrowHook: string;
  rowHook?: string;
  onOpen?: () => void;
};

export function FindingRow({
  children,
  arrowHook,
  rowHook,
  onOpen,
}: FindingRowProps) {
  if (!onOpen) {
    return (
      <div className={FINDING_ROW_CLASS} data-parity={rowHook}>
        {children}
      </div>
    );
  }

  return (
    <button
      className={cn("group/finding rounded-field", FINDING_ROW_CLASS)}
      data-parity={rowHook}
      onClick={onOpen}
      type="button"
    >
      {children}
      <ArrowRight
        aria-hidden="true"
        className="shrink-0 text-text-secondary group-hover/finding:text-text-primary"
        data-parity={arrowHook}
        size={16}
      />
    </button>
  );
}

/** `footer` follows the list inside the section, such as the action that clears its entries. */
export function FindingSection({
  heading,
  children,
  footer,
}: {
  heading: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId}>
      <h3 className={cn(EYEBROW_CLASS, "mb-2")} id={headingId}>
        {heading}
      </h3>
      <ul aria-labelledby={headingId} className="divide-y divide-border-subtle">
        {children}
      </ul>
      {footer}
    </section>
  );
}
