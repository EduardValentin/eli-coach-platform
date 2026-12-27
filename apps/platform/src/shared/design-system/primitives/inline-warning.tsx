import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

export function InlineWarning({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-start gap-2 text-sm text-feedback-warning">
      <TriangleAlert aria-hidden="true" className="mt-0.5 shrink-0" size={16} />
      {children}
    </span>
  );
}
