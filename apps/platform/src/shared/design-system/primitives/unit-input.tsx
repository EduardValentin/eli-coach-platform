import * as React from "react";

import { cn } from "../lib/cn";
import { Input } from "./input";

export type FieldUnit = "%" | "g" | "kcal" | "serving" | "servings";

/** `key` marks the one value a screen is about. */
export type FieldEmphasis = "default" | "key";

const UNIT_CLEARANCE_CLASS: Record<FieldUnit, string> = {
  "%": "pr-8",
  g: "pr-7",
  kcal: "pr-13",
  serving: "pr-16",
  servings: "pr-17.5",
};

const EMPHASIS_CLASS: Record<FieldEmphasis, string> = {
  default: "",
  key: "border-brand-primary text-value-lg md:text-value-lg",
};

type UnitInputProps = React.ComponentPropsWithoutRef<typeof Input> & {
  unit: FieldUnit;
  emphasis?: FieldEmphasis;
};

export const UnitInput = React.forwardRef<HTMLInputElement, UnitInputProps>(
  (
    {
      "aria-describedby": describedBy,
      className,
      emphasis = "default",
      unit,
      ...inputProps
    },
    ref,
  ) => {
    const unitId = React.useId();

    return (
      <span className={cn("relative block w-full", className)}>
        <Input
          aria-describedby={describedBy ? `${unitId} ${describedBy}` : unitId}
          className={cn(
            "text-right tabular-nums",
            UNIT_CLEARANCE_CLASS[unit],
            EMPHASIS_CLASS[emphasis],
            "font-semibold",
          )}
          ref={ref}
          {...inputProps}
        />
        <span
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-text-secondary"
          id={unitId}
        >
          {unit}
        </span>
      </span>
    );
  },
);

UnitInput.displayName = "UnitInput";
