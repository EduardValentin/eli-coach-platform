import * as React from "react";

import { cn } from "../lib/cn";
import { describedByOf } from "../lib/described-by";
import { FieldError } from "./field-error";
import { FieldHint } from "./field-hint";
import { Label, LabelSuffix, type LabelLayout } from "./label";

type FieldLabelSuffix = { text: string };

type FieldHintPlacement = "before-control" | "after-control";

export type FieldControlAttributes = {
  "aria-describedby": string | undefined;
  "aria-invalid": boolean;
  id: string;
};

type FieldLayoutProps = Omit<
  React.ComponentPropsWithoutRef<"div">,
  "children"
> & {
  children: (controlAttributes: FieldControlAttributes) => React.ReactNode;
  error?: string;
  hint?: string;
  /** For a group around the field that the hint also describes. */
  hintId?: string;
  hintPlacement?: FieldHintPlacement;
  label: React.ReactNode;
  labelAdornment?: React.ReactNode;
  labelLayout?: LabelLayout;
  labelVisibility?: "screen-reader";
  required?: boolean;
  suffixes?: readonly FieldLabelSuffix[];
};

export function FieldLayout({
  children,
  className,
  error,
  hint,
  hintId: givenHintId,
  hintPlacement = "before-control",
  label,
  labelAdornment,
  labelLayout = "wrap",
  labelVisibility,
  required,
  suffixes = [],
  ...props
}: FieldLayoutProps) {
  const controlId = React.useId();
  const hintId = givenHintId ?? `${controlId}-hint`;
  const messageId = `${controlId}-message`;
  const invalid = error !== undefined;
  const hintLine = hint && <FieldHint id={hintId}>{hint}</FieldHint>;

  return (
    <div className={cn("grid gap-2", className)} {...props}>
      <Label
        className={cn({ "sr-only": labelVisibility === "screen-reader" })}
        htmlFor={controlId}
        invalid={invalid}
        layout={labelLayout}
        required={required}
        trailing={
          <>
            {suffixes.map((suffix) => (
              <LabelSuffix key={suffix.text}>{suffix.text}</LabelSuffix>
            ))}
            {labelAdornment}
          </>
        }
      >
        {label}
      </Label>
      {hintPlacement === "before-control" && hintLine}
      {children({
        "aria-describedby": describedByOf(
          hint ? hintId : undefined,
          invalid ? messageId : undefined,
        ),
        "aria-invalid": invalid,
        id: controlId,
      })}
      {hintPlacement === "after-control" && hintLine}
      <FieldError id={messageId} message={error} />
    </div>
  );
}
