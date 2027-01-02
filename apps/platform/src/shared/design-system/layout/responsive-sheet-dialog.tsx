import { Dialog as RadixDialog } from "radix-ui";
import { useState, type ReactNode, type RefObject } from "react";

import { cn } from "../lib/cn";

import {
  DialogFrame,
  DialogFrameDescription,
  DialogFrameTitle,
  type DialogDismissal,
} from "../lib/dialog-frame";
import { BottomSheet } from "./bottom-sheet";
import {
  SheetBodyPresenceProvider,
  SheetCloseContext,
  SheetTitleContext,
  ShownHeaderContext,
  type SheetClose,
  type ShownHeader,
} from "./sheet-dialog-parts";
import { useIsMobileViewport } from "../lib/viewport";

type DesktopPlacement = "centred" | "drawer";

type SheetDialogWidth = "full" | "fit" | "form" | "media";

type ResponsiveSheetDialogProps = {
  children: ReactNode;
  description?: string;
  desktopPlacement?: DesktopPlacement;
  dismissal?: DialogDismissal;
  initialFocus?: RefObject<HTMLElement | null>;
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  returnFocusTo?: RefObject<HTMLElement | null>;
  sheetClose?: SheetClose;
  title: string;
  width?: SheetDialogWidth;
};

const DIALOG_WIDTH_CLASS: Record<SheetDialogWidth, string> = {
  full: "",
  fit: "sm:w-fit",
  form: "sm:max-w-lg",
  media: "sm:max-w-4xl",
};

export function ResponsiveSheetDialog({
  children,
  description,
  desktopPlacement = "centred",
  dismissal = "allowed",
  initialFocus,
  onEscapeKeyDown,
  onOpenChange,
  open,
  returnFocusTo,
  sheetClose = "none",
  title,
  width = "full",
}: ResponsiveSheetDialogProps) {
  const isMobileViewport = useIsMobileViewport();
  const [shownHeader, setShownHeader] = useState<ShownHeader | null>(null);
  const spokenDescription = shownHeader ? shownHeader.description : description;
  const content = (
    <SheetTitleContext.Provider value={title}>
      <ShownHeaderContext.Provider value={setShownHeader}>
        <SheetBodyPresenceProvider>{children}</SheetBodyPresenceProvider>
      </ShownHeaderContext.Provider>
    </SheetTitleContext.Provider>
  );

  if (isMobileViewport) {
    return (
      <BottomSheet
        description={spokenDescription}
        dismissal={dismissal}
        initialFocus={initialFocus}
        onEscapeKeyDown={onEscapeKeyDown}
        labels={shownHeader ? "shown" : "spoken"}
        onOpenChange={onOpenChange}
        open={open}
        returnFocusTo={returnFocusTo}
        title={title}
      >
        <SheetCloseContext.Provider
          value={dismissal === "allowed" ? sheetClose : "none"}
        >
          {content}
        </SheetCloseContext.Provider>
      </BottomSheet>
    );
  }

  const descriptionAttributes = spokenDescription
    ? {}
    : { "aria-describedby": undefined };

  return (
    <RadixDialog.Root onOpenChange={onOpenChange} open={open}>
      <DialogFrame
        className={cn("flex flex-col gap-0 overflow-hidden", {
          [cn("max-h-[85vh] sm:max-w-2xl", DIALOG_WIDTH_CLASS[width])]:
            desktopPlacement === "centred",
        })}
        dismissal={dismissal}
        initialFocus={initialFocus}
        onEscapeKeyDown={onEscapeKeyDown}
        placement={desktopPlacement}
        returnFocusTo={returnFocusTo}
        {...descriptionAttributes}
      >
        {!shownHeader && (
          <>
            <DialogFrameTitle className="sr-only">{title}</DialogFrameTitle>
            {description && (
              <DialogFrameDescription className="sr-only">
                {description}
              </DialogFrameDescription>
            )}
          </>
        )}
        {content}
      </DialogFrame>
    </RadixDialog.Root>
  );
}
