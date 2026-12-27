import { cn } from "~/shared/design-system/lib";

import {
  MACROS,
  type Macro,
  type MacroShares,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

export const MACRO_FILL_CLASS: Record<Macro, string> = {
  protein: "bg-tint-red",
  carbs: "bg-tint-blue",
  fat: "bg-tint-amber",
};

export function MacroSplitBar({ shares }: { shares: MacroShares }) {
  return (
    <div
      aria-hidden="true"
      className="flex h-2.5 gap-0.5 overflow-hidden rounded-full"
    >
      {MACROS.filter((macro) => shares[macro] > 0).map((macro) => (
        <span
          className={cn("basis-0", MACRO_FILL_CLASS[macro])}
          key={macro}
          style={{ flexGrow: shares[macro] }}
        />
      ))}
    </div>
  );
}
