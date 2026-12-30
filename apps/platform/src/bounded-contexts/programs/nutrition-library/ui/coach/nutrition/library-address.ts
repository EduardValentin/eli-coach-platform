import { useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router";
import { z } from "zod";

import {
  COACH_NUTRITION_PATH,
  COACH_RECIPES_PATH,
} from "~/bounded-contexts/programs/nutrition-library/public/paths";

const libraryReturnStateSchema = z.object({
  library: z.string().startsWith("?"),
});

export type LibraryReturnState = z.infer<typeof libraryReturnStateSchema>;

export function libraryReturnState(search: string): LibraryReturnState {
  return { library: search };
}

export function libraryReturnPath(state: unknown, fallback: string): string {
  const carried = libraryReturnStateSchema.safeParse(state);

  return carried.success
    ? `${COACH_NUTRITION_PATH}${carried.data.library}`
    : fallback;
}

export function returnPathAfterSave(
  redirectTo: string,
  libraryPath: string,
): string {
  const returnsToLibrary =
    redirectTo === COACH_NUTRITION_PATH || redirectTo === COACH_RECIPES_PATH;

  return returnsToLibrary ? libraryPath : redirectTo;
}

function subscribeToNothing() {
  return () => {};
}

export function useLibraryPathCarriedByInAppNavigation(
  fallback: string,
): string {
  const { state } = useLocation();
  const reachedInApp = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
  const [libraryPath] = useState(() =>
    libraryReturnPath(reachedInApp ? state : null, fallback),
  );

  return libraryPath;
}
