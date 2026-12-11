import * as React from "react";

import { cn } from "../lib/cn";

const LABEL_TEXT_CLASS = "text-sm font-medium";

const CAPTION_INK_CLASS = "text-text-label";

const LABEL_LAYOUT_CLASSES = {
  inline: "flex items-center gap-2",
  wrap: "flex flex-wrap items-baseline gap-1.5",
} as const;

const REQUIRED_MARK_PLACEMENTS = {
  inline: "-ml-1.5",
  wrap: "-ml-1",
  text: "ml-0.5",
} as const;

export type LabelLayout = keyof typeof LABEL_LAYOUT_CLASSES;

type RequiredMarkPlacement = keyof typeof REQUIRED_MARK_PLACEMENTS;

export function RequiredMark({
  placement = "text",
}: {
  placement?: RequiredMarkPlacement;
}) {
  return (
    <>
      <span aria-hidden="true" className={REQUIRED_MARK_PLACEMENTS[placement]}>
        *
      </span>{" "}
      <span className="sr-only">(required)</span>
    </>
  );
}

type LabelProps = React.ComponentPropsWithoutRef<"label"> & {
  htmlFor: string;
  invalid?: boolean;
  layout?: LabelLayout;
  required?: boolean;
  trailing?: React.ReactNode;
};

export const Label = React.forwardRef<HTMLLabelElement, LabelProps>(
  (
    {
      children,
      className,
      htmlFor,
      invalid,
      layout = "inline",
      required,
      trailing,
      ...props
    },
    ref,
  ) => (
    <label
      ref={ref}
      className={cn(
        LABEL_TEXT_CLASS,
        LABEL_LAYOUT_CLASSES[layout],
        "leading-none select-none peer-disabled:cursor-not-allowed peer-disabled:opacity-50 data-[error=true]:text-feedback-danger",
        className,
      )}
      data-error={invalid}
      htmlFor={htmlFor}
      {...props}
    >
      {children}
      {required && <RequiredMark placement={layout} />}
      {trailing}
    </label>
  ),
);

Label.displayName = "Label";

type LegendProps = React.ComponentPropsWithoutRef<"legend"> & {
  layout?: LabelLayout;
  required?: boolean;
  trailing?: React.ReactNode;
};

export const Legend = React.forwardRef<HTMLLegendElement, LegendProps>(
  (
    { children, className, layout = "wrap", required, trailing, ...props },
    ref,
  ) => (
    <legend
      ref={ref}
      className={cn(
        LABEL_TEXT_CLASS,
        CAPTION_INK_CLASS,
        LABEL_LAYOUT_CLASSES[layout],
        "mb-1",
        className,
      )}
      {...props}
    >
      {children}
      {required && <RequiredMark placement={layout} />}
      {trailing}
    </legend>
  ),
);

Legend.displayName = "Legend";

type FieldCaptionProps = React.ComponentPropsWithoutRef<"p">;

export const FieldCaption = React.forwardRef<
  HTMLParagraphElement,
  FieldCaptionProps
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn(LABEL_TEXT_CLASS, CAPTION_INK_CLASS, className)}
    {...props}
  />
));

FieldCaption.displayName = "FieldCaption";

type LabelSuffixProps = React.ComponentPropsWithoutRef<"span">;

export const LabelSuffix = React.forwardRef<HTMLSpanElement, LabelSuffixProps>(
  ({ className, ...props }, ref) => (
    <span
      ref={ref}
      className={cn("font-normal text-text-secondary", className)}
      {...props}
    />
  ),
);

LabelSuffix.displayName = "LabelSuffix";
