import type { ComponentPropsWithoutRef } from "react";

import { cn } from "../lib/cn";

type BrandWordmarkTone = "primary" | "inverted" | "brand";

const TONE_CLASS_NAME: Record<BrandWordmarkTone, string> = {
  primary: "text-text-primary",
  inverted: "text-text-inverted",
  brand: "text-brand-primary",
};

type BrandWordmarkProps = Omit<ComponentPropsWithoutRef<"span">, "children"> & {
  tone?: BrandWordmarkTone;
};

export function BrandWordmark({
  className,
  tone = "primary",
  ...props
}: BrandWordmarkProps) {
  return (
    <span
      {...props}
      className={cn(
        "font-heading font-medium uppercase leading-none tracking-wordmark transition-colors",
        TONE_CLASS_NAME[tone],
        className,
      )}
      data-testid="brand-wordmark"
    >
      Evoa
    </span>
  );
}
