import { Info } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "~/shared/design-system/lib";

type InfoNoteProps = {
  children: ReactNode;
  className?: string;
  id?: string;
};

export function InfoNote({ children, className, id }: InfoNoteProps) {
  return (
    <p
      className={cn(
        "flex items-start gap-2 text-sm text-text-primary",
        className,
      )}
      id={id}
    >
      <Info
        aria-hidden="true"
        className="mt-0.5 shrink-0 text-text-secondary"
        size={16}
      />
      {children}
    </p>
  );
}
