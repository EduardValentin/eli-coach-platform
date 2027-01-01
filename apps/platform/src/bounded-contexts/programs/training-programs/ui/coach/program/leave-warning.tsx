import { ConfirmDialog } from "~/shared/design-system/overlays";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useNavigate } from "react-router";

import { hasUnsentChanges, type DraftSaving } from "./use-autosaved-draft";

/** Marks a link in a list that closes first and then leaves through `leaveFor`, so the click reaches the list. */
export const LEAVES_ONCE_CLOSED = { "data-leaves-once-closed": "" };

type Leaving = { to: string; returnFocusTo: RefObject<HTMLElement | null> };

type ClickKeys = Pick<
  MouseEvent,
  "metaKey" | "ctrlKey" | "shiftKey" | "altKey" | "button"
>;

function isOnBuilder(pathname: string, builderPath: string): boolean {
  return pathname === builderPath || pathname.startsWith(`${builderPath}/`);
}

export function opensElsewhere(
  event: ClickKeys,
  link: HTMLAnchorElement,
): boolean {
  const modified =
    event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

  return (
    modified ||
    event.button !== 0 ||
    (link.target !== "" && link.target !== "_self")
  );
}

function leavingLinkOf(event: MouseEvent, builderPath: string): Leaving | null {
  if (event.defaultPrevented || !(event.target instanceof Element)) return null;
  const element = event.target.closest(
    "a[href]:not([download]):not([data-leaves-once-closed])",
  );
  if (!(element instanceof HTMLAnchorElement) || opensElsewhere(event, element))
    return null;
  const url = new URL(element.href);
  if (
    url.origin !== window.location.origin ||
    isOnBuilder(url.pathname, builderPath)
  )
    return null;

  return {
    to: `${url.pathname}${url.search}${url.hash}`,
    returnFocusTo: { current: element },
  };
}

export function warnBeforeUnload(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = "";
}

type LeaveGuardOptions = { builderPath: string; saving: DraftSaving };

/** Saves the draft before the coach leaves the builder, and asks first when it cannot be saved. */
export function useLeaveGuard({ builderPath, saving }: LeaveGuardOptions) {
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const [asking, setAsking] = useState(false);
  const latestSaving = useRef(saving);
  latestSaving.current = saving;
  const unsent = hasUnsentChanges(saving.state);

  useEffect(() => {
    if (!unsent) return;
    window.addEventListener("beforeunload", warnBeforeUnload);

    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [unsent]);

  const leaveFor = useCallback(
    async (destination: Leaving) => {
      setLeaving(destination);
      const { state, failing, saveNow } = latestSaving.current;
      if (!hasUnsentChanges(state)) {
        navigate(destination.to);
        return;
      }
      const result = failing ? "not-saved" : await saveNow();
      if (result === "saved") navigate(destination.to);
      if (result === "not-saved") setAsking(true);
    },
    [navigate],
  );

  useEffect(() => {
    if (!unsent) return;
    const holdLeaving = (event: MouseEvent) => {
      const link = leavingLinkOf(event, builderPath);
      if (!link) return;
      event.preventDefault();
      event.stopPropagation();
      void leaveFor(link);
    };
    document.addEventListener("click", holdLeaving, true);

    return () => document.removeEventListener("click", holdLeaving, true);
  }, [unsent, builderPath, leaveFor]);

  function leaveWithoutSaving() {
    setAsking(false);
    if (leaving) navigate(leaving.to);
  }

  return {
    leaveFor,
    warning: {
      open: asking,
      onOpenChange: setAsking,
      onConfirm: leaveWithoutSaving,
      returnFocusTo: leaving?.returnFocusTo,
    },
  };
}

type LeaveWarningProps = ReturnType<typeof useLeaveGuard>["warning"];

export function LeaveWarning(props: LeaveWarningProps) {
  return (
    <ConfirmDialog
      cancelLabel="Keep editing"
      confirmLabel="Leave without saving"
      description="Your latest changes aren’t saved yet. If you leave now, they’re lost."
      title="Unsaved changes"
      tone="destructive"
      {...props}
    />
  );
}
