import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { ArrowRight } from "lucide-react";
import { useId, type MouseEvent, type ReactNode } from "react";
import { Link } from "react-router";

import { LEAVES_ONCE_CLOSED, opensElsewhere } from "./leave-warning";

const FINDING_ROW_CLASS =
  "flex min-h-12 w-full items-center gap-3 py-3 text-left md:min-h-9 md:py-1.5";
const OPENING_ROW_CLASS = cn("group/finding rounded-field", FINDING_ROW_CLASS);

function OpeningArrow() {
  return (
    <ArrowRight
      aria-hidden="true"
      className="shrink-0 text-text-secondary group-hover/finding:text-text-primary"
      size={16}
    />
  );
}

type FindingRowProps = {
  children: ReactNode;
  onOpen?: () => void;
};

export function FindingRow({ children, onOpen }: FindingRowProps) {
  if (!onOpen) {
    return <div className={FINDING_ROW_CLASS}>{children}</div>;
  }

  return (
    <button className={OPENING_ROW_CLASS} onClick={onOpen} type="button">
      {children}
      <OpeningArrow />
    </button>
  );
}

type FindingLinkRowProps = {
  children: ReactNode;
  to: string;
  onOpen: () => void;
};

/** A finding whose place is another page, which `onOpen` leaves for once the list has closed. */
export function FindingLinkRow({ children, to, onOpen }: FindingLinkRowProps) {
  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (opensElsewhere(event, event.currentTarget)) return;
    event.preventDefault();
    onOpen();
  }

  return (
    <Link
      {...LEAVES_ONCE_CLOSED}
      className={OPENING_ROW_CLASS}
      onClick={open}
      to={to}
    >
      {children}
      <OpeningArrow />
    </Link>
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
      <h3 className={cn(WIDGET_TITLE_CLASS, "mb-2")} id={headingId}>
        {heading}
      </h3>
      <ul aria-labelledby={headingId}>{children}</ul>
      {footer}
    </section>
  );
}
