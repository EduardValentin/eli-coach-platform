import { X } from "lucide-react";
import { Dialog as RadixDialog } from "radix-ui";
import type { ComponentPropsWithoutRef, RefObject } from "react";

import { cn } from "./cn";
import { useReturnFocusToOpener } from "./use-return-focus-to-opener";

type DialogFramePlacement = "centred" | "drawer" | "screen" | "viewer";

export type DialogDismissal = "allowed" | "locked";

type DialogFrameProps = Omit<
  ComponentPropsWithoutRef<typeof RadixDialog.Content>,
  "onCloseAutoFocus" | "onOpenAutoFocus"
> & {
  dismissal?: DialogDismissal;
  initialFocus?: RefObject<HTMLElement | null>;
  placement?: DialogFramePlacement;
  returnFocusTo?: RefObject<HTMLElement | null>;
};

export function focusOnOpen(
  initialFocus: RefObject<HTMLElement | null> | undefined,
  event: Event,
) {
  const target = initialFocus?.current;
  if (!target) return;

  event.preventDefault();
  target.focus();
}

export function preventDismissalWhenLocked(dismissal: DialogDismissal) {
  return (event: Event) => {
    if (dismissal === "locked") {
      event.preventDefault();
    }
  };
}

const FRAME_CLASS =
  "fixed bg-surface-base duration-200 motion-safe:data-[state=closed]:animate-[ui-popover-out_200ms_ease] motion-safe:data-[state=open]:animate-[ui-popover-in_200ms_ease]";

const FULL_SCREEN_CLASS =
  "inset-0 flex h-dvh flex-col gap-0 overflow-hidden shadow-none pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]";

const OVERLAY_LAYER_CLASS = {
  centred: "z-50",
  drawer: "z-50",
  screen: "z-sheet-overlay",
  viewer: "z-50",
} satisfies Record<DialogFramePlacement, string>;

const PLACEMENTS_WITH_CLOSE: readonly DialogFramePlacement[] = [
  "centred",
  "drawer",
];

const PLACEMENT_CLASS = {
  centred:
    "z-50 top-1/2 left-1/2 w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-compact border shadow-action-hover",
  drawer:
    "z-50 inset-y-0 right-0 h-dvh w-full max-w-lg shadow-floating motion-safe:data-[state=closed]:animate-[ui-drawer-out_200ms_ease] motion-safe:data-[state=open]:animate-[ui-drawer-in_200ms_ease]",
  screen: cn(FULL_SCREEN_CLASS, "z-sheet"),
  viewer: cn(
    FULL_SCREEN_CLASS,
    "z-50 lg:inset-auto lg:top-1/2 lg:left-1/2 lg:h-[min(90dvh,56rem)] lg:w-[calc(100%-4rem)] lg:max-w-6xl lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-card lg:border lg:shadow-action-hover",
  ),
} satisfies Record<DialogFramePlacement, string>;

export function DialogFrame({
  children,
  className,
  dismissal = "allowed",
  initialFocus,
  onEscapeKeyDown,
  onInteractOutside,
  placement = "centred",
  returnFocusTo,
  ...props
}: DialogFrameProps) {
  const { rememberOpener, returnFocusToOpener } =
    useReturnFocusToOpener(returnFocusTo);
  const preventWhenLocked = preventDismissalWhenLocked(dismissal);

  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay
        className={cn(
          "fixed inset-0 bg-overlay-modal motion-safe:data-[state=closed]:animate-[ui-overlay-out_150ms_ease] motion-safe:data-[state=open]:animate-[ui-overlay-in_150ms_ease]",
          OVERLAY_LAYER_CLASS[placement],
        )}
      />
      <RadixDialog.Content
        className={cn(FRAME_CLASS, PLACEMENT_CLASS[placement], className)}
        onCloseAutoFocus={returnFocusToOpener}
        onEscapeKeyDown={(event) => {
          onEscapeKeyDown?.(event);
          preventWhenLocked(event);
        }}
        onInteractOutside={(event) => {
          onInteractOutside?.(event);
          preventWhenLocked(event);
        }}
        onOpenAutoFocus={(event) => {
          rememberOpener();
          focusOnOpen(initialFocus, event);
        }}
        {...props}
      >
        {children}
        {PLACEMENTS_WITH_CLOSE.includes(placement) &&
          dismissal === "allowed" && (
            <RadixDialog.Close className="hit-area absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100">
              <X aria-hidden="true" className="size-4" />
              <span className="sr-only">Close</span>
            </RadixDialog.Close>
          )}
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
}

export const DialogFrameClose = RadixDialog.Close;

export function DialogFrameTitle({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof RadixDialog.Title>) {
  return (
    <RadixDialog.Title
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  );
}

export function DialogFrameDescription({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof RadixDialog.Description>) {
  return (
    <RadixDialog.Description
      className={cn("text-sm text-text-muted", className)}
      {...props}
    />
  );
}
