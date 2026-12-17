import { cn, DOCUMENT_MARK_CLASS } from "~/shared/design-system/lib";

type PositionBadgeSize = "viewer" | "document";

const SIZE_CLASS: Record<PositionBadgeSize, string> = {
  viewer: "h-7 min-w-7 px-1.5 text-xs",
  document: cn(DOCUMENT_MARK_CLASS, "px-[0.45em]"),
};

type PositionBadgeProps = { label: string; size?: PositionBadgeSize };

export function PositionBadge({ label, size = "viewer" }: PositionBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-surface-neutral font-semibold text-text-primary tabular-nums",
        SIZE_CLASS[size],
      )}
    >
      {label}
    </span>
  );
}
