import { X } from "lucide-react";
import type { ComponentPropsWithoutRef } from "react";

import { cn } from "../lib/cn";
import { Button } from "./button";
import { NOTICE_SURFACE_CLASS } from "./notice-surface";

type DismissibleNoticeProps = Omit<ComponentPropsWithoutRef<"div">, "role"> & {
  body?: "paragraph" | "paragraphs";
  onDismiss: () => void;
};

export function DismissibleNotice({
  body = "paragraph",
  children,
  className,
  onDismiss,
  ...props
}: DismissibleNoticeProps) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 text-left",
        NOTICE_SURFACE_CLASS,
        className,
      )}
      role="status"
      {...props}
    >
      {body === "paragraph" ? (
        <p className="flex-1 text-sm text-text-secondary">{children}</p>
      ) : (
        <div className="min-w-0 flex-1 space-y-2 text-sm wrap-anywhere text-text-secondary">
          {children}
        </div>
      )}
      <Button
        aria-label="Dismiss"
        className="-mt-1 -mr-2 text-text-secondary"
        onClick={onDismiss}
        size="icon-xs"
        variant="outline"
      >
        <X aria-hidden="true" size={16} />
      </Button>
    </div>
  );
}
