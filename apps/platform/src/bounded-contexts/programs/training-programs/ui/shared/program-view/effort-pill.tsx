import type { ReactNode } from "react";

import { cn } from "~/shared/design-system/lib";

export type EffortTone = "low" | "mid" | "high";

/** `inline` sits in running text; `numeral` and `word` stand in a table's cell. */
type EffortSize = "inline" | "numeral" | "word";

const TONE_CLASS: Record<EffortTone, string> = {
  low: "bg-effort-low-soft text-effort-low-ink",
  mid: "bg-effort-mid-soft text-effort-mid-ink",
  high: "bg-effort-high-fill text-surface-base",
};

const SIZE_CLASS: Record<EffortSize, string> = {
  inline: "min-w-[1lh] px-1.5",
  numeral: "h-7 min-w-9 px-2.5 text-base",
  word: "h-7 px-2.5 text-sm",
};

type EffortPillProps = {
  tone: EffortTone;
  size: EffortSize;
  children: ReactNode;
};

export function EffortPill({ tone, size, children }: EffortPillProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap tabular-nums",
        TONE_CLASS[tone],
        SIZE_CLASS[size],
      )}
    >
      {children}
    </span>
  );
}
