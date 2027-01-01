import { useId } from "react";

import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { cardVariants } from "~/shared/design-system/primitives";

import { DAY_GUTTER_CLASS } from "./day-layout";
import { part } from "./program-text-placement";
import { TextParts } from "./text-parts";

/** The notes a version's nutrition carries; nothing when they are blank. */
export function CoachNotesCard({ notes }: { notes: string }) {
  const headingId = useId();
  const parts = part(notes, null);
  if (parts.length === 0) return null;

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        cardVariants({ variant: "panel" }),
        DAY_GUTTER_CLASS,
        "grid gap-2 py-4 @md:py-5",
      )}
    >
      <h3 className={WIDGET_TITLE_CLASS} id={headingId}>
        Coach&apos;s notes
      </h3>
      <TextParts headingLevel="h4" parts={parts} />
    </section>
  );
}
