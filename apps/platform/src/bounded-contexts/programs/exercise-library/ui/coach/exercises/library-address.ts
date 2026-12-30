import { carriedLibraryPath } from "~/shared/design-system/lib";

import { COACH_TRAINING_PATH } from "~/bounded-contexts/programs/exercise-library/public/paths";

export {
  libraryReturnState,
  type LibraryReturnState,
} from "~/shared/design-system/lib";

export function libraryReturnPath(state: unknown): string {
  return carriedLibraryPath(state, {
    fallback: COACH_TRAINING_PATH,
    library: COACH_TRAINING_PATH,
  });
}

export function returnPathAfterSave(
  redirectTo: string,
  libraryPath: string,
): string {
  return redirectTo === COACH_TRAINING_PATH ? libraryPath : redirectTo;
}
