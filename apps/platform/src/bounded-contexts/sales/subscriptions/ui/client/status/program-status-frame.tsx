import { PortalWidget } from "~/shared/design-system/portal";
import { ClipboardList } from "lucide-react";
import type { ReactNode } from "react";

type ProgramStatusFrameProps = {
  eyebrow: string;
  label: string;
  line: string | null;
  children?: ReactNode;
  afterWidget?: ReactNode;
};

export function ProgramStatusFrame({
  eyebrow,
  label,
  line,
  children,
  afterWidget,
}: ProgramStatusFrameProps) {
  return (
    <div className="mb-8">
      <PortalWidget
        headingId="program-status-heading"
        icon={ClipboardList}
        title={<span>{eyebrow}</span>}
        voice={<span>{label}</span>}
      >
        {line !== null && (
          <p className="mt-1 max-w-2xl text-sm text-text-secondary">{line}</p>
        )}
        {children}
      </PortalWidget>
      {afterWidget}
    </div>
  );
}
