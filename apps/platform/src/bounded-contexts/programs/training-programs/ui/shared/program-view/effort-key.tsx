import type { CardioIntensity } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { useDocumentWording } from "./document-wording";
import { IntensityValue } from "./intensity-value";

/** `panel` is the reading view's list; `term` sets the intensity as a term beside its talk test in the document. */
type EffortKeyLayout = "panel" | "term";

type LayoutClasses = {
  list: string;
  item: string;
  talkTest: string;
  pill: "viewer" | "document";
};

const LAYOUT_CLASSES: Record<EffortKeyLayout, LayoutClasses> = {
  panel: {
    list: "grid gap-3",
    item: "flex items-center gap-3",
    talkTest: "text-base text-text-primary",
    pill: "viewer",
  },
  term: {
    pill: "document",
    list: "grid grid-cols-[auto_minmax(0,1fr)] items-center justify-items-start gap-x-3 gap-y-1.5",
    item: "contents",
    talkTest: "text-document-body text-text-primary",
  },
};

type EffortKeyProps = {
  intensities: readonly CardioIntensity[];
  layout?: EffortKeyLayout;
};

/** What each of the day's intensities means, by the talk test. */
export function EffortKey({ intensities, layout = "panel" }: EffortKeyProps) {
  const { cardio } = useDocumentWording();
  if (intensities.length === 0) return null;
  const classes = LAYOUT_CLASSES[layout];

  return (
    <dl className={classes.list}>
      {intensities.map((intensity) => (
        <div className={classes.item} key={intensity}>
          <dt>
            <IntensityValue intensity={intensity} size={classes.pill} />
          </dt>
          <dd className={classes.talkTest}>
            {cardio.intensities[intensity].talkTest}
          </dd>
        </div>
      ))}
    </dl>
  );
}
