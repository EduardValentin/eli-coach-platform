import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const ENABLED_ONLY_MODIFIER = "not-aria-disabled";

const twMerge = extendTailwindMerge({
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
      tracking: ["label", "section-eyebrow"],
      leading: ["display-snug"],
      container: [
        "reading",
        "content",
        "portal",
        "stage",
        "measure",
        "rail-wrap",
        "set-line",
        "public-nutrition-columns",
      ],
      animate: ["heartbeat", "panel-enter", "progress-indeterminate"],
    },
    classGroups: {
      z: [{ z: ["sheet-overlay", "sheet", "floating-over-sheet"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
