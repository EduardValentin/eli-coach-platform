import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Tabs as RadixTabs } from "radix-ui";

import { cn } from "../lib/cn";

const PAIRS_A_FOURTH_TRIGGER_BELOW_SM =
  "max-sm:has-[>*:nth-child(4)]:grid max-sm:has-[>*:nth-child(4)]:w-full max-sm:has-[>*:nth-child(4)]:grid-cols-2 max-sm:has-[>*:nth-child(4)]:[&>*:nth-child(odd):last-child]:col-span-2";

const tabsListClasses = cva(
  "inline-flex w-fit items-center justify-center bg-surface-neutral text-text-muted",
  {
    variants: {
      variant: {
        default: "h-9 rounded-compact p-[3px]",
        segmented: cn(
          "h-auto max-w-full flex-wrap gap-1 rounded-compact border border-control-border-soft p-[3px]",
          PAIRS_A_FOURTH_TRIGGER_BELOW_SM,
        ),
        rail: "grid h-auto w-full items-stretch rounded-none bg-transparent p-0",
        raised:
          "grid h-(--size-control-lg) w-full grid-cols-2 items-stretch rounded-control bg-surface-muted p-1",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

const ACTIVE_FILL_CLASSES =
  "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground";

const tabsTriggerClasses = cva(
  "relative hit-area inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-field px-2 py-1 text-sm font-medium text-text-primary transition-[color,box-shadow] hover:text-primary disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: ACTIVE_FILL_CLASSES,
        segmented: cn(
          ACTIVE_FILL_CLASSES,
          "h-auto flex-auto px-4 py-[11px] font-semibold sm:px-5 data-[state=active]:[&_[data-slot=badge]]:bg-surface-base data-[state=active]:[&_[data-slot=badge]]:text-primary data-[state=active]:[&_[data-slot=badge]]:opacity-100",
        ),
        rail: cn(
          ACTIVE_FILL_CLASSES,
          "h-auto flex-auto justify-normal rounded-none font-normal whitespace-normal hover:text-text-primary before:inset-x-0",
          "data-[state=inactive]:hover:inset-ring data-[state=inactive]:hover:inset-ring-current",
          "data-[state=active]:z-10 data-[state=active]:border-primary data-[state=active]:shadow-[inset_0_-3px_0_var(--color-selected-day-edge)] data-[state=active]:hover:border-primary-hover data-[state=active]:hover:bg-primary-hover",
          "focus-visible:z-20 data-[state=active]:[--color-focus-ring:var(--color-primary-foreground)]",
          "data-[state=active]:[--focus-ring-offset:-4px]! data-[state=active]:[--focus-ring-halo:inset_0_-6px_0_var(--color-selected-day-edge)]!",
        ),
        raised: cn(
          "h-auto rounded-compact text-base font-semibold hover:text-brand-primary-hover focus-visible:z-10",
          "data-[state=active]:bg-surface-base data-[state=active]:text-brand-primary-hover data-[state=active]:shadow-card",
        ),
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

const tabsContentClasses = cva("flex-1 outline-none", {
  variants: {
    variant: {
      default: "",
      segmented: "rounded-card",
      rail: "",
      raised: "",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

type TabsVariant = NonNullable<VariantProps<typeof tabsListClasses>["variant"]>;

const TabsVariantContext = React.createContext<TabsVariant>("default");

type TabsProps = React.ComponentPropsWithoutRef<typeof RadixTabs.Root> & {
  variant?: TabsVariant;
};

export const Tabs = React.forwardRef<HTMLDivElement, TabsProps>(
  ({ className, variant = "default", ...props }, ref) => (
    <TabsVariantContext.Provider value={variant}>
      <RadixTabs.Root
        ref={ref}
        className={cn("flex flex-col gap-2", className)}
        {...props}
      />
    </TabsVariantContext.Provider>
  ),
);

Tabs.displayName = "Tabs";

export const TabsList = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof RadixTabs.List>
>(({ className, ...props }, ref) => {
  const variant = React.useContext(TabsVariantContext);

  return (
    <RadixTabs.List
      ref={ref}
      className={cn(tabsListClasses({ variant }), className)}
      {...props}
    />
  );
});

TabsList.displayName = "TabsList";

function isSelectingPress(event: React.MouseEvent<HTMLButtonElement>) {
  return event.button === 0 && !event.ctrlKey && !event.currentTarget.disabled;
}

/**
 * Radix focuses a pressed trigger from script on mousedown, which browsers draw
 * as keyboard focus; focusing it first without the ring keeps a click ringless.
 */
function focusWithoutRing(event: React.MouseEvent<HTMLButtonElement>) {
  if (isSelectingPress(event)) {
    event.currentTarget.focus({ focusVisible: false } as FocusOptions);
  }
}

export const TabsTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<typeof RadixTabs.Trigger>
>(({ className, onMouseDown, ...props }, ref) => {
  const variant = React.useContext(TabsVariantContext);

  return (
    <RadixTabs.Trigger
      ref={ref}
      className={cn(tabsTriggerClasses({ variant }), className)}
      onMouseDown={(event) => {
        onMouseDown?.(event);
        if (!event.defaultPrevented) focusWithoutRing(event);
      }}
      {...props}
    />
  );
});

TabsTrigger.displayName = "TabsTrigger";

export const TabsContent = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof RadixTabs.Content>
>(({ className, ...props }, ref) => {
  const variant = React.useContext(TabsVariantContext);

  return (
    <RadixTabs.Content
      ref={ref}
      className={cn(tabsContentClasses({ variant }), className)}
      {...props}
    />
  );
});

TabsContent.displayName = "TabsContent";
