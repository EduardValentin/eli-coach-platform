import type { ReactNode } from "react";

import { cn } from "../lib/cn";
import {
  DOCUMENT_EYEBROW_CLASS,
  DOCUMENT_FIGURE_CLASS,
  DOCUMENT_META_CLASS,
  LABEL_CLASS,
  VALUE_CLASS,
  VALUE_LG_CLASS,
  WIDGET_TITLE_CLASS,
} from "../lib/typography";

type ReadingSize = "default" | "md" | "lg" | "document";

const VALUE_CLASS_BY_SIZE: Record<ReadingSize, string> = {
  default: VALUE_CLASS,
  md: WIDGET_TITLE_CLASS,
  lg: cn(VALUE_LG_CLASS, "tabular-nums"),
  document: DOCUMENT_FIGURE_CLASS,
};

const LABEL_CLASS_BY_SIZE: Record<ReadingSize, string> = {
  default: LABEL_CLASS,
  md: LABEL_CLASS,
  lg: LABEL_CLASS,
  document: DOCUMENT_EYEBROW_CLASS,
};

const UNIT_CLASS_BY_SIZE = {
  md: "ml-1 text-sm font-normal text-text-secondary",
  lg: "ml-1 text-sm font-medium tracking-normal text-text-secondary",
  document: cn(DOCUMENT_META_CLASS, "ml-[0.4em] font-normal"),
} as const;

type ReadingContent = {
  label: ReactNode;
  labelAdornment?: ReactNode;
  value: ReactNode;
  className?: string;
  as?: "dl-item" | "block";
  valueParity?: string;
  detail?: ReactNode;
  detailParity?: string;
};

type DefaultReading = ReadingContent & { size?: "default"; unit?: never };

type UnitReading = ReadingContent & {
  size: "md" | "lg" | "document";
  unit?: string;
};

type ReadingProps = DefaultReading | UnitReading;

export function Reading({
  label,
  labelAdornment,
  value,
  size = "default",
  unit,
  className,
  as = "block",
  valueParity,
  detail,
  detailParity,
}: ReadingProps) {
  const LabelTag = as === "dl-item" ? "dt" : "p";
  const ValueTag = as === "dl-item" ? "dd" : "p";

  return (
    <div className={className}>
      <LabelTag
        className={cn(LABEL_CLASS_BY_SIZE[size], {
          "flex items-center gap-1": labelAdornment != null,
        })}
      >
        {label}
        {labelAdornment}
      </LabelTag>
      <ValueTag
        className={cn("mt-1", VALUE_CLASS_BY_SIZE[size])}
        data-parity={valueParity}
      >
        {value}
        {unit && size !== "default" && (
          <span className={UNIT_CLASS_BY_SIZE[size]}>{unit}</span>
        )}
      </ValueTag>
      {detail != null && (
        <ValueTag
          className={cn("text-text-secondary", {
            "mt-1 text-xs": size !== "md",
            "mt-0.5 text-sm tabular-nums": size === "md",
          })}
          data-parity={detailParity}
        >
          {detail}
        </ValueTag>
      )}
    </div>
  );
}
