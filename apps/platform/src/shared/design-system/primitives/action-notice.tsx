import { X } from "lucide-react";
import type { ReactNode, Ref } from "react";

import { cn } from "../lib/cn";
import { Button } from "./button";
import { NOTICE_SURFACE_CLASS } from "./notice-surface";

type NoticeDismissal = {
  label: string;
  onDismiss: () => void;
  ref?: Ref<HTMLButtonElement>;
};

type ActionNoticeProps = {
  action: ReactNode;
  children: ReactNode;
  dismiss?: NoticeDismissal;
  label: string;
};

export function ActionNotice({
  action,
  children,
  dismiss,
  label,
}: ActionNoticeProps) {
  return (
    <div
      aria-label={label}
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-3",
        NOTICE_SURFACE_CLASS,
      )}
      role="group"
    >
      <p className="min-w-0 grow basis-64 text-sm text-text-primary tabular-nums">
        {children}
      </p>
      <div className="flex items-center gap-3">
        {action}
        {dismiss && (
          <Button
            aria-label={dismiss.label}
            className="text-text-secondary"
            onClick={dismiss.onDismiss}
            ref={dismiss.ref}
            size="icon-xs"
            variant="outline"
          >
            <X aria-hidden="true" size={16} />
          </Button>
        )}
      </div>
    </div>
  );
}
