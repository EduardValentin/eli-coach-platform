import type { ReactNode } from "react";

import { cn } from "~/shared/design-system/lib";
import { cardVariants } from "~/shared/design-system/primitives";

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

/** The heading and the strip measure the same width, so the arrows shrink where the days gain their names. */
const CARD_INSET_CLASS = "@container px-2";

/** The week's heading and actions over the block's texts, when open, and the week's days. */
export function WeekCard({ week, nav, rail, texts }: WeekCardProps) {
  return (
    <TextDisclosureGroup>
      <div
        className={cn(
          cardVariants({ variant: "panel" }),
          "grid grid-cols-1 gap-4 py-3",
        )}
      >
        <div className={CARD_INSET_CLASS}>{nav}</div>
        {week.isWritten && (
          <>
            <TextDisclosurePanel
              gutter="week"
              headingLevel="h3"
              parts={texts}
              value={WEEK_TEXTS}
            />
            <div className={CARD_INSET_CLASS}>{rail}</div>
          </>
        )}
      </div>
    </TextDisclosureGroup>
  );
}
