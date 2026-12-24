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
  onDrawerOpenAutoFocus?: (event: Event) => void;
  onDrawerCloseAutoFocus?: (event: Event) => void;
  children: ReactNode;
};

/** A panel on the program builder's right: a pane beside the draft, or a drawer over it. */
export function SidePanelFrame({
  presentation,
  headingId,
  onClose,
  onDrawerOpenAutoFocus,
  onDrawerCloseAutoFocus,
  children,
}: SidePanelFrameProps) {
  if (presentation === "pane") {
    return (
      <aside
        aria-labelledby={headingId}
        className="flex w-80 max-w-[40%] shrink-0 flex-col border-l border-border-default bg-surface-base"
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
        onOpenAutoFocus={onDrawerOpenAutoFocus}
      >
        {children}
      </SheetContent>
    </Sheet>
  );
}

type SidePanelTitleProps = {
  presentation: SidePanelPresentation;
  headingId: string;
  children: ReactNode;
};

export function SidePanelTitle({
  presentation,
  headingId,
  children,
}: SidePanelTitleProps) {
  if (presentation === "drawer") {
    return (
      <SheetTitle
        className={cn(
          WIDGET_TITLE_CLASS,
          "flex min-h-12 items-center font-body",
        )}
      >
        {children}
      </SheetTitle>
    );
  }

  return (
    <h2 className={WIDGET_TITLE_CLASS} id={headingId}>
      {children}
    </h2>
  );
}
