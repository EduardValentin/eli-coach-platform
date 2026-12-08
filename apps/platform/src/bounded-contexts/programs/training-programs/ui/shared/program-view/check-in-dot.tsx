import { cn } from "~/shared/design-system/lib";

type CheckInDotSize = "sm" | "md";
/** `current` draws the dot in the text colour around it, for a cell whose fill the marker colour would vanish on. */
type CheckInDotInk = "marker" | "current";

const SIZE_CLASS: Record<CheckInDotSize, string> = {
  sm: "size-2",
  md: "size-2.5",
};
const INK_CLASS: Record<CheckInDotInk, string> = {
  marker: "bg-check-in-marker",
  current: "bg-current",
};

type CheckInDotProps = {
  size?: CheckInDotSize;
  ink?: CheckInDotInk;
  parity?: string;
  className?: string;
};

export function CheckInDot({
  size = "sm",
  ink = "marker",
  parity,
  className,
}: CheckInDotProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "shrink-0 rounded-full",
        INK_CLASS[ink],
        SIZE_CLASS[size],
        className,
      )}
      data-parity={parity}
    />
  );
}
