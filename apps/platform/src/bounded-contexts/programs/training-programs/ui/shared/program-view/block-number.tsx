import { cn } from "~/shared/design-system/lib";

import type { BlockType } from "~/bounded-contexts/programs/training-programs/public/program-editing";

/** `document`: a block chapter's number, its box about the chapter title's cap height. */
type BlockNumberSize = "xs" | "sm" | "md" | "document";

type BlockNumberProps = {
  block: { type: BlockType };
  index: number;
  size: BlockNumberSize;
  parity?: string;
};

const SIZE_CLASS: Record<BlockNumberSize, string> = {
  xs: "size-5.5 text-xs leading-none",
  sm: "size-7 text-xs",
  md: "size-8 text-sm",
  document: "size-[1.6em] font-body text-document-note leading-none",
};

export const BLOCK_RULE: Record<BlockType, string> = {
  foundation: "border-training-foundation",
  hypertrophy: "border-training-hypertrophy",
  strength: "border-training-strength",
  deload: "border-training-deload",
};

export function BlockNumber({ block, index, size, parity }: BlockNumberProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-tile border-2 bg-surface-base font-semibold text-text-primary tabular-nums",
        SIZE_CLASS[size],
        BLOCK_RULE[block.type],
      )}
      data-parity={parity}
    >
      {index + 1}
    </span>
  );
}
