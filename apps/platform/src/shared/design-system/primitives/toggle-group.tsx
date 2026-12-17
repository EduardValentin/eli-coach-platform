import * as React from "react";
import { ToggleGroup as RadixToggleGroup } from "radix-ui";

import { cn } from "../lib/cn";

type ToggleGroupProps = Omit<
  Extract<
    React.ComponentPropsWithoutRef<typeof RadixToggleGroup.Root>,
    { type: "multiple" }
  >,
  "type"
>;

export const ToggleGroup = React.forwardRef<
  React.ElementRef<typeof RadixToggleGroup.Root>,
  ToggleGroupProps
>(({ className, ...props }, ref) => (
  <RadixToggleGroup.Root
    className={cn("flex w-fit items-center gap-4", className)}
    data-slot="toggle-group"
    ref={ref}
    role="toolbar"
    type="multiple"
    {...props}
  />
));

ToggleGroup.displayName = "ToggleGroup";

export const ToggleGroupItem = React.forwardRef<
  React.ElementRef<typeof RadixToggleGroup.Item>,
  React.ComponentPropsWithoutRef<typeof RadixToggleGroup.Item>
>(({ className, ...props }, ref) => (
  <RadixToggleGroup.Item
    className={cn(
      "relative hit-area inline-flex size-(--size-control-xs) shrink-0 items-center justify-center rounded-field bg-transparent text-text-primary transition-colors outline-none hover:bg-surface-quiet disabled:pointer-events-none disabled:opacity-50 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
      className,
    )}
    data-slot="toggle-group-item"
    ref={ref}
    {...props}
  />
));

ToggleGroupItem.displayName = "ToggleGroupItem";
