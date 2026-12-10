import type { ReactNode } from "react";

import { cn } from "~/shared/design-system/lib";
import { cardVariants } from "~/shared/design-system/primitives";

import { DAY_GUTTER_CLASS } from "./day-layout";
import { TextDisclosureGroup, TextDisclosurePanel } from "./text-disclosure";
import type { TextPart } from "./program-text";
import { WEEK_TEXTS } from "./week-nav";
import type { WeekView } from "./week-view";

type WeekCardProps = {
  week: WeekView;
  nav: ReactNode;
  rail: ReactNode;
  texts: readonly TextPart[];
};

/** The week's heading and actions over the block's texts, when open, and the week's days. */
export function WeekCard({ week, nav, rail, texts }: WeekCardProps) {
  return (
    <TextDisclosureGroup>
      <div
        className={cn(
          cardVariants({ variant: "panel" }),
          "overflow-hidden @3xl:overflow-visible",
        )}
        data-parity="week-card"
        data-parity-root="WeekCard"
      >
        <div
          className={cn(DAY_GUTTER_CLASS, "pt-4 pb-5 @3xl:pt-5", {
            "@3xl:pb-0": week.isWritten,
          })}
        >
          <div
            className={cn({
              "@3xl:border-b @3xl:border-border-subtle @3xl:pb-5":
                week.isWritten,
            })}
          >
            {nav}
          </div>
        </div>
        <TextDisclosurePanel
          headingLevel="h3"
          parts={texts}
          value={WEEK_TEXTS}
        />
        {week.isWritten && (
          <div className="-mx-px -mb-px @max-rail-wrap:m-0 @max-rail-wrap:px-3 @max-rail-wrap:pb-3 @3xl:m-0 @3xl:px-6 @3xl:pt-4 @3xl:pb-6">
            {rail}
          </div>
        )}
      </div>
    </TextDisclosureGroup>
  );
}
