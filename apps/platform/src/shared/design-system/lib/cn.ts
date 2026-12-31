import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const ENABLED_ONLY_MODIFIER = "not-aria-disabled";

const twMerge = extendTailwindMerge<"hit-area">({
  experimentalParseClassName: ({ className, parseClassName }) => {
    const parsed = parseClassName(className);

    return {
      ...parsed,
      modifiers: parsed.modifiers.filter(
        (modifier) => modifier !== ENABLED_ONLY_MODIFIER,
      ),
    };
  },
  extend: {
    theme: {
      text: [
        "micro",
        "caption",
        "label",
        "md",
        "display-sm",
        "display-md",
        "display-lg",
        "public-my-method-figure-heading",
        "public-cycle-phase",
        "public-workout-note",
        "phone-caption",
        "phone-title",
        "phone-value",
        "value-lg",
        "public-footer-cta-heading-sm",
        "public-footer-cta-heading-md",
        "document-title",
        "document-chapter",
        "document-section",
        "document-figure",
        "document-card",
        "document-body",
        "document-table",
        "document-note",
      ],
      radius: [
        "checkbox",
        "tile",
        "field",
        "compact",
        "control",
        "card",
        "panel",
        "phone-frame",
      ],
      shadow: [
        "soft",
        "card",
        "action",
        "action-hover",
        "raised",
        "floating",
        "tab-bar",
        "public-footer-cta-sheet",
        "phone-frame",
        "public-platform-cloud",
        "public-platform-cloud-active",
        "drawer",
      ],
      tracking: ["label", "section-eyebrow", "wordmark"],
      leading: ["display-snug", "document-prose"],
      container: [
        "reading",
        "prose-measure",
        "content",
        "portal",
        "stage",
        "measure",
        "day-names",
        "program-columns",
        "set-line",
        "public-nutrition-columns",
      ],
      animate: ["heartbeat", "panel-enter", "progress-indeterminate"],
    },
    classGroups: {
      "hit-area": ["hit-area", "hit-area-above", "hit-area-end"],
      z: [{ z: ["sheet-overlay", "sheet", "floating-over-sheet"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
