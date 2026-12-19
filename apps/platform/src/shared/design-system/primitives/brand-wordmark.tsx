import type { ComponentPropsWithoutRef } from "react";

import { cn } from "../lib/cn";

type BrandWordmarkTone = "primary" | "inverted" | "brand";

type BrandWordmarkForm = "full" | "initial";

const TONE_CLASS_NAME: Record<BrandWordmarkTone, string> = {
  primary: "text-text-primary",
  inverted: "text-text-inverted",
  brand: "text-brand-primary",
};

type BrandWordmarkProps = Omit<ComponentPropsWithoutRef<"span">, "children"> & {
  form?: BrandWordmarkForm;
  tone?: BrandWordmarkTone;
};

export function BrandWordmark({
  className,
  form = "full",
  tone = "primary",
  ...props
}: BrandWordmarkProps) {
  const baseClassName = cn(
    "font-heading font-medium leading-none transition-colors",
    TONE_CLASS_NAME[tone],
  );

  if (form === "initial") {
    return (
      <span
        role="img"
        aria-label="Evoa"
        {...props}
        className={cn(baseClassName, className)}
        data-testid="brand-initial"
      >
        E
      </span>
    );
  }

  return (
    <span
      {...props}
      className={cn(
        baseClassName,
        "-mr-(--tracking-wordmark) uppercase tracking-wordmark",
        className,
      )}
      data-testid="brand-wordmark"
    >
      Evoa
    </span>
  );
}
