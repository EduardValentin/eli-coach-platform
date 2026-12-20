import type { ReactNode, Ref } from "react";

import { cn } from "../lib/cn";
import { EYEBROW_CLASS, PORTAL_PAGE_TITLE_CLASS } from "../lib/typography";

type HeaderActionsPlacement = "below-title-on-phone" | "beside-title";

const PLACEMENT_CLASS: Record<HeaderActionsPlacement, string> = {
  "below-title-on-phone":
    "flex-col md:flex-row md:items-end md:justify-between",
  "beside-title": "flex-row flex-wrap items-end justify-between",
};

type PortalPageHeaderProps = {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  actionsPlacement?: HeaderActionsPlacement;
  headingId?: string;
  headingRef?: Ref<HTMLHeadingElement>;
};

export function PortalPageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  actionsPlacement = "below-title-on-phone",
  headingId,
  headingRef,
}: PortalPageHeaderProps) {
  const focusable = headingRef !== undefined;

  const heading = (
    <h1
      id={headingId}
      className={cn(PORTAL_PAGE_TITLE_CLASS, { "outline-none": focusable })}
      ref={headingRef}
      tabIndex={focusable ? -1 : undefined}
    >
      {title}
    </h1>
  );

  return (
    <header
      className={cn("mb-8 flex gap-4", PLACEMENT_CLASS[actionsPlacement])}
    >
      <div className="space-y-2">
        {eyebrow ? (
          <hgroup className="space-y-1">
            <p className={EYEBROW_CLASS}>{eyebrow}</p>
            {heading}
          </hgroup>
        ) : (
          heading
        )}
        {subtitle && <p className="text-text-secondary">{subtitle}</p>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-4 md:shrink-0">
          {actions}
        </div>
      )}
    </header>
  );
}
