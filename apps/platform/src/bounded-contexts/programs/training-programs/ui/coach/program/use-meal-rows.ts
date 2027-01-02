import {
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";

import type { Meal } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { mealRowControl, type MealRowControl } from "./meal-row";
import { usePendingFocus } from "./use-pending-focus";

type MealRowsOptions = {
  /** The list that holds the rows. */
  rows: RefObject<HTMLElement | null>;
  /** Takes the focus when the panel opens as a drawer. */
  title: RefObject<HTMLElement | null>;
  /** The saved name of a row, or undefined when the list has no such row. */
  nameOf: (rowId: string) => string | undefined;
  /** The other row that already has this time. */
  timeTaker: (rowId: string, time: string) => Meal | undefined;
  onClose: () => void;
};

type RefusedTime = { rowId: string; time: string };
type AskedRemoval = { rowId: string };

/** How a side panel's rows of `MealRow` behave: a refused time, the removal question asked in a row, and what Escape and closing do while a name is half typed. */
export function useMealRows({
  rows,
  title,
  nameOf,
  timeTaker,
  onClose,
}: MealRowsOptions) {
  const [refusedTime, setRefusedTime] = useState<RefusedTime | null>(null);
  const [askedRemoval, setAskedRemoval] = useState<AskedRemoval | null>(null);
  const askedRemovalOf = askedRemoval?.rowId ?? null;
  const focusLater = usePendingFocus();
  const returningToRemove = useRef(false);
  const refusedTimeTakenBy =
    refusedTime && timeTaker(refusedTime.rowId, refusedTime.time);
  if (refusedTime && !refusedTimeTakenBy) setRefusedTime(null);

  function controlOf(rowId: string, control: MealRowControl) {
    return mealRowControl(rows.current, rowId, control);
  }

  function forgetRefusedTime(rowId: string) {
    if (refusedTime?.rowId === rowId) setRefusedTime(null);
  }

  // An open time list gives the focus back by itself once it has closed; taking it sooner lets the Enter that chose the time open the list again.
  function followRetimed(rowId: string) {
    const listIsClosed = document.activeElement === controlOf(rowId, "time");
    focusLater(() => {
      const time = controlOf(rowId, "time");
      time?.scrollIntoView({ block: "nearest" });

      return listIsClosed ? time : null;
    });
  }

  // A new object each time: asking again in the same row has to render, which is what returns the focus to Cancel.
  function askRemoval(rowId: string) {
    setAskedRemoval({ rowId });
    focusLater(() => {
      controlOf(rowId, "removalQuestion")?.scrollIntoView({
        block: "nearest",
      });

      return controlOf(rowId, "cancelRemoval");
    });
  }

  function keep(rowId: string) {
    setAskedRemoval(null);
    focusLater(() => {
      returningToRemove.current = true;
      const button = controlOf(rowId, "remove");
      button?.focus();
      returningToRemove.current = false;

      return button;
    });
  }

  // A press on the drawer's backdrop closes it before the field loses focus, which is what saves a name.
  function close() {
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && rows.current?.contains(focused)) {
      focused.blur();
    }
    onClose();
  }

  function isHalfTypedName(field: EventTarget | null): boolean {
    if (!(field instanceof HTMLInputElement)) return false;
    const rowId = field.closest<HTMLElement>("[data-meal-id]")?.dataset.mealId;
    const name = rowId === undefined ? undefined : nameOf(rowId);

    return name !== undefined && field.value !== name;
  }

  return {
    controlOf,
    /** The row whose time she last chose is another row's: that other row. */
    takenBy: (rowId: string) =>
      refusedTime?.rowId === rowId
        ? (refusedTimeTakenBy ?? undefined)
        : undefined,
    refuseTime: (rowId: string, time: string) =>
      setRefusedTime({ rowId, time }),
    forgetRefusedTime,
    followRetimed,
    /** The row that asks whether to remove it. */
    askedRemovalOf,
    askRemoval,
    keep,
    dropQuestion: () => setAskedRemoval(null),
    // The button's hint opens on focus and would take the Escape meant for the drawer.
    onRemoveFocus: (event: FocusEvent<HTMLButtonElement>) => {
      if (returningToRemove.current) event.preventDefault();
    },
    // The drawer and an open time list answer Escape first and mark it handled.
    onRowsKeyDown: (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (askedRemovalOf && !isHalfTypedName(event.target)) {
        keep(askedRemovalOf);
      }
    },
    close,
    frame: {
      onClose: close,
      onDrawerEscapeKeyDown: (event: globalThis.KeyboardEvent) => {
        if (isHalfTypedName(event.target)) {
          event.preventDefault();
        } else if (askedRemovalOf) {
          event.preventDefault();
          keep(askedRemovalOf);
        }
      },
      onDrawerOpenAutoFocus: (event: Event) => {
        event.preventDefault();
        title.current?.focus();
      },
    },
  };
}
