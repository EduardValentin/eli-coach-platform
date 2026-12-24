import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "../lib/cn";

const badgeClasses = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden whitespace-nowrap rounded-field border px-2 py-0.5 text-xs font-medium transition-[color,box-shadow] [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      tone: {
        "brand-secondary":
          "border-brand-secondary/20 bg-brand-secondary-surface text-brand-secondary-ink",
        muted: "border-border-default text-text-muted",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        pending:
          "border-status-pending/20 bg-status-pending-soft text-status-pending-ink",
        success:
          "border-feedback-success/20 bg-feedback-success-soft text-success-ink",
        danger:
          "border-feedback-danger/20 bg-feedback-danger/5 text-text-primary [&>svg]:text-feedback-danger",
        "training-recovery":
          "border-transparent bg-training-recovery-soft text-training-recovery-ink",
        "tint-slate":
          "border-transparent bg-tint-slate-soft text-text-primary [&>svg]:text-text-secondary",
        "tint-violet":
          "border-transparent bg-tint-violet-soft text-text-primary [&>svg]:text-text-secondary",
        "tint-lime":
          "border-transparent bg-tint-lime-soft text-text-primary [&>svg]:text-text-secondary",
        "tint-cyan":
          "border-transparent bg-tint-cyan-soft text-text-primary [&>svg]:text-text-secondary",
        count:
          "min-w-5 rounded-full border-transparent bg-current/10 px-1.5 text-xs font-medium tabular-nums",
        "count-on-fill":
          "min-w-5 rounded-full border-transparent bg-surface-base px-1.5 text-xs font-medium tabular-nums",
      },
    },
    defaultVariants: {
      tone: "muted",
    },
  },
);

type BadgeProps = React.ComponentPropsWithoutRef<"span"> &
  VariantProps<typeof badgeClasses>;

export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, tone, ...props }, ref) => (
    <span
      ref={ref}
      className={cn(badgeClasses({ tone }), className)}
      data-slot="badge"
      {...props}
    />
  ),
);

Badge.displayName = "Badge";
