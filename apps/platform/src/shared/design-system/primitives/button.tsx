import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "../lib/cn";

const buttonClasses = cva(
  "relative hit-area inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap transition-colors outline-none disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-invalid:border-feedback-danger [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground not-aria-disabled:hover:bg-primary-hover",
        secondary:
          "bg-brand-secondary text-brand-secondary-foreground not-aria-disabled:hover:bg-brand-secondary-hover",
        inverted:
          "bg-surface-inverted text-text-inverted not-aria-disabled:hover:bg-brand-primary",
        outline:
          "border border-control-border-soft bg-surface-base text-text-label not-aria-disabled:hover:bg-surface-quiet not-aria-disabled:hover:text-text-primary",
        "outline-brand":
          "border border-brand-primary text-brand-primary not-aria-disabled:hover:bg-brand-primary/5",
        ghost:
          "text-text-label aria-invalid:text-feedback-danger not-aria-disabled:hover:bg-surface-quiet not-aria-disabled:hover:text-text-primary",
        "ghost-ink":
          "text-text-label aria-invalid:text-feedback-danger not-aria-disabled:hover:bg-text-primary not-aria-disabled:hover:text-surface-base",
        "ghost-muted":
          "text-text-secondary aria-invalid:text-feedback-danger not-aria-disabled:hover:bg-surface-quiet not-aria-disabled:hover:text-text-primary",
        "ghost-brand":
          "text-brand-primary aria-invalid:text-feedback-danger not-aria-disabled:hover:bg-brand-primary/5",
        "soft-brand":
          "bg-brand-primary-surface text-brand-primary-hover not-aria-disabled:hover:bg-brand-primary/15",
        destructive:
          "bg-feedback-danger text-text-inverted not-aria-disabled:hover:bg-feedback-danger/90",
        "destructive-outline":
          "border border-feedback-danger/30 bg-surface-base text-feedback-danger not-aria-disabled:hover:bg-feedback-danger/10",
        glass:
          "border border-text-inverted/30 bg-surface-inverted/5 text-text-inverted backdrop-blur-sm not-aria-disabled:hover:bg-surface-inverted/15",
        ink: "bg-text-primary text-surface-base not-aria-disabled:hover:bg-brand-primary",
        "on-brand":
          "bg-surface-base text-brand-primary not-aria-disabled:hover:bg-surface-subtle",
        disclosure:
          "text-text-secondary not-aria-disabled:hover:bg-surface-quiet not-aria-disabled:hover:text-text-primary data-[state=open]:text-text-primary [&>svg:last-child]:transition-transform motion-reduce:[&>svg:last-child]:transition-none data-[state=open]:[&>svg:last-child]:rotate-180",
        drop: "w-full border border-dashed border-control-border-soft bg-surface-subtle text-text-secondary not-aria-disabled:hover:border-primary not-aria-disabled:hover:bg-primary-soft not-aria-disabled:hover:text-primary data-[drop=ready]:border-primary/40 data-[drop=ready]:bg-primary-soft data-[drop=over]:border-primary data-[drop=over]:bg-primary-soft data-[drop=over]:text-primary",
      },
      corner: {
        field: "rounded-field",
        control: "rounded-control",
        pill: "rounded-full",
      },
      size: {
        xs: "h-(--size-control-xs) px-3 text-md/5 has-[>svg]:px-2.5",
        sm: "h-(--size-control-sm) px-4 text-md/5 has-[>svg]:px-3",
        md: "h-(--size-control-md) px-6 text-base has-[>svg]:px-5",
        "md-wide": "h-(--size-control-md) px-6 text-base",
        "md-grow":
          "min-h-(--size-control-md) px-5 py-2 text-base whitespace-normal",
        lg: "h-(--size-control-lg) px-8 text-base",
        "lg-tight": "h-(--size-control-lg) px-4 text-base",
        xl: "h-(--size-control-xl) px-12 text-lg",
        inline:
          "h-auto w-fit whitespace-normal px-0 text-left text-md/5 has-[>svg]:px-0",
        "icon-xs": "size-(--size-control-xs) rounded-full",
        "icon-sm": "size-(--size-control-sm) rounded-full",
        "icon-md":
          "size-(--size-control-md) rounded-full [&_svg:not([class*='size-'])]:size-5",
      },
      width: {
        content: "",
        full: "w-full shrink",
        "full-below-sm": "w-full sm:w-auto",
      },
      weight: {
        regular: "font-normal",
        medium: "font-medium",
        semibold: "font-semibold",
      },
      textSize: {
        sm: "text-md/5",
        base: "text-base",
        lg: "text-lg",
      },
      lettering: {
        plain: "",
        wide: "tracking-wide",
        caps: "uppercase tracking-widest",
      },
      elevation: {
        flat: "",
        card: "shadow-card",
        raised:
          "shadow-action transition-all not-aria-disabled:hover:shadow-action-hover",
      },
      press: {
        none: "",
        scale:
          "transition-all motion-safe:not-aria-disabled:active:scale-[0.98]",
      },
    },
    compoundVariants: [
      { variant: "disclosure", weight: "medium", class: "font-normal" },
      { variant: "drop", size: "md", class: "text-md/5" },
      {
        size: ["xs", "sm", "md", "inline", "icon-xs", "icon-sm"],
        class: "[&_svg:not([class*='size-'])]:size-4",
      },
    ],
    defaultVariants: {
      variant: "primary",
      corner: "field",
      size: "md",
      width: "content",
      weight: "medium",
      lettering: "plain",
      elevation: "flat",
      press: "none",
    },
  },
);

type ButtonVariantProps = VariantProps<typeof buttonClasses>;

type ButtonVariantOptions = ButtonVariantProps & { className?: string };

export function buttonVariants({
  className,
  ...variants
}: ButtonVariantOptions = {}): string {
  return cn(buttonClasses(variants), className);
}

type ButtonProps = React.ComponentPropsWithoutRef<"button"> &
  ButtonVariantProps;

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      corner,
      elevation,
      lettering,
      press,
      size,
      textSize,
      variant,
      weight,
      width,
      type = "button",
      ...props
    },
    ref,
  ) => (
    <button
      ref={ref}
      type={type}
      className={buttonVariants({
        className,
        corner,
        elevation,
        lettering,
        press,
        size,
        textSize,
        variant,
        weight,
        width,
      })}
      {...props}
    />
  ),
);

Button.displayName = "Button";
