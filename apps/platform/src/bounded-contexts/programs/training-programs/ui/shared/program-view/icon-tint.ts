import type { recipeTintOf } from "~/bounded-contexts/programs/nutrition-library/public/nutrition-visuals";

export const ICON_TINT_CLASS: Record<
  ReturnType<typeof recipeTintOf>,
  string
> = {
  teal: "bg-brand-secondary-surface text-brand-secondary",
  amber: "bg-tint-amber-soft text-text-secondary",
};
