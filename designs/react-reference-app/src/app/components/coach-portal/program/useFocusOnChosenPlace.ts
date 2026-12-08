import { useMemo, useRef, type RefObject } from 'react';
import type { SaveState } from './useAutosavedDraft';

type FocusOnChosenPlace = {
  /** Call when a finding is chosen, before the list or dialog that listed it closes. */
  placeChosen: () => void;
  /** Where the list or dialog gives focus back: the place heading after a choice, nowhere new while the changed-elsewhere dialog takes over, else the usual return. */
  returnFocusTo: RefObject<HTMLElement | null>;
};

export function useFocusOnChosenPlace(placeHeading: RefObject<HTMLElement | null>, state: SaveState): FocusOnChosenPlace {
  const chosen = useRef(false);
  const latest = useRef(state);
  latest.current = state;
  return useMemo(
    () => ({
      placeChosen: () => {
        chosen.current = true;
      },
      returnFocusTo: {
        get current() {
          const wasChosen = chosen.current;
          chosen.current = false;
          const focused = document.activeElement;
          if (latest.current === 'changed-elsewhere') return focused instanceof HTMLElement ? focused : null;
          return wasChosen ? placeHeading.current : null;
        },
      },
    }),
    [placeHeading],
  );
}
