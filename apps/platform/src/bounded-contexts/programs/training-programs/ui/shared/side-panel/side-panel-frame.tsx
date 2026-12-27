import type { ReactNode } from "react";

import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "~/shared/design-system/overlays";

export type SidePanelPresentation = "pane" | "drawer";

type SidePanelFrameProps = {
  presentation: SidePanelPresentation;
  headingId: string;
  onClose: () => void;
  width?: "default" | "wide";
  onDrawerOpenAutoFocus?: (event: Event) => void;
  onDrawerCloseAutoFocus?: (event: Event) => void;
  onDrawerEscapeKeyDown?: (event: KeyboardEvent) => void;
  children: ReactNode;
};

/** A panel on the program builder's right: a pane beside the draft, or a drawer over it. */
export function SidePanelFrame({
  presentation,
  headingId,
  onClose,
  width = "default",
  onDrawerOpenAutoFocus,
  onDrawerCloseAutoFocus,
  onDrawerEscapeKeyDown,
  children,
}: SidePanelFrameProps) {
  if (presentation === "pane") {
    return (
      <aside
        aria-labelledby={headingId}
        className={cn(
          "flex max-w-[40%] shrink-0 flex-col border-l border-border-default bg-surface-base",
          { "w-80": width === "default", "w-96": width === "wide" },
        )}
      >
        {children}
      </aside>
    );
  }

  return (
    <Sheet onOpenChange={(open) => !open && onClose()} open>
      <SheetContent
        aria-describedby={undefined}
        className="bg-surface-base p-0 sm:max-w-sm"
        onCloseAutoFocus={onDrawerCloseAutoFocus}
        onEscapeKeyDown={onDrawerEscapeKeyDown}
        onOpenAutoFocus={onDrawerOpenAutoFocus}
      >
        {children}
      </SheetContent>
    </Sheet>
  );
}

const TITLE_SIZE_CLASSES = {
  default: cn(WIDGET_TITLE_CLASS, "font-body"),
  display:
    "font-heading text-display-sm font-semibold tracking-tight text-text-primary",
};

type SidePanelTitleProps = {
  presentation: SidePanelPresentation;
  headingId: string;
  size?: keyof typeof TITLE_SIZE_CLASSES;
  children: ReactNode;
};

export function SidePanelTitle({
  presentation,
  headingId,
  size = "default",
  children,
}: SidePanelTitleProps) {
  if (presentation === "drawer") {
    return (
      <SheetTitle
        className={cn("flex min-h-12 items-center", TITLE_SIZE_CLASSES[size])}
      >
        {children}
      </SheetTitle>
    );
  }

  return (
    <h2 className={TITLE_SIZE_CLASSES[size]} id={headingId}>
      {children}
    </h2>
  );
}
