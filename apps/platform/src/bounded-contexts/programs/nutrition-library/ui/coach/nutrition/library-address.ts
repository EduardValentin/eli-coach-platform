import { carriedLibraryPath } from "~/shared/design-system/lib";

import {
  COACH_NUTRITION_PATH,
  COACH_RECIPES_PATH,
} from "~/bounded-contexts/programs/nutrition-library/public/paths";

export {
  libraryReturnState,
  type LibraryReturnState,
} from "~/shared/design-system/lib";

export function libraryReturnPath(state: unknown, fallback: string): string {
  return carriedLibraryPath(state, { fallback, library: COACH_NUTRITION_PATH });
}

export function returnPathAfterSave(
  redirectTo: string,
  libraryPath: string,
): string {
  const returnsToLibrary =
    redirectTo === COACH_NUTRITION_PATH || redirectTo === COACH_RECIPES_PATH;

  return returnsToLibrary ? libraryPath : redirectTo;
}
