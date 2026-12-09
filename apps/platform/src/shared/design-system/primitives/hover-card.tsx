import * as React from "react";
import { HoverCard as RadixHoverCard } from "radix-ui";

import { cn } from "../lib/cn";

const OPEN_DELAY_MS = 150;
const CLOSE_DELAY_MS = 200;

export function HoverCard({
  closeDelay = CLOSE_DELAY_MS,
  openDelay = OPEN_DELAY_MS,
  ...props
}: React.ComponentProps<typeof RadixHoverCard.Root>) {
  return (
    <RadixHoverCard.Root
      closeDelay={closeDelay}
      openDelay={openDelay}
      {...props}
    />
  );
}

export const HoverCardTrigger = RadixHoverCard.Trigger;

type HoverCardContentProps = React.ComponentPropsWithoutRef<
  typeof RadixHoverCard.Content
>;

export const HoverCardContent = React.forwardRef<
  React.ElementRef<typeof RadixHoverCard.Content>,
  HoverCardContentProps
>(({ className, sideOffset = 4, ...props }, ref) => (
  <RadixHoverCard.Portal>
    <RadixHoverCard.Content
      className={cn(
        "z-floating-over-sheet origin-(--radix-hover-card-content-transform-origin) rounded-card border bg-surface-base p-4 text-text-primary shadow-action outline-none motion-safe:data-[state=closed]:animate-[ui-popover-out_150ms_ease-out] motion-safe:data-[state=open]:animate-[ui-popover-in_150ms_ease-out]",
        className,
      )}
      ref={ref}
      sideOffset={sideOffset}
      {...props}
    />
  </RadixHoverCard.Portal>
));

HoverCardContent.displayName = "HoverCardContent";
