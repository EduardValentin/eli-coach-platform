import { VALUE_CLASS } from "~/shared/design-system/lib";
import { IconHint } from "~/shared/design-system/primitives";
import { Info } from "lucide-react";
import type { ReactNode } from "react";

type ReadOnlyValueProps = {
  value: ReactNode;
  hint: { text: string; label: string };
};

export function ReadOnlyValue({ value, hint }: ReadOnlyValueProps) {
  return (
    <span className="flex items-center gap-2">
      <span className={VALUE_CLASS}>{value}</span>
      <IconHint
        icon={<Info aria-hidden="true" size={16} />}
        label={hint.label}
        tone="muted"
      >
        {hint.text}
      </IconHint>
    </span>
  );
}
