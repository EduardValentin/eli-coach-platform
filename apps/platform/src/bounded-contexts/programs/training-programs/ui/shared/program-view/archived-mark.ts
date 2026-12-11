import { createContext, useContext } from "react";

import type { LibraryExercise } from "~/bounded-contexts/programs/training-programs/public/program-editing";

/** The coach sees which exercises are archived in her library; the client never does. */
export type ArchivedMark = "shown" | "hidden";

export const ArchivedMarkContext = createContext<ArchivedMark>("shown");

export function useShowsArchivedMark(
  exercise: LibraryExercise | undefined,
): boolean {
  return (
    useContext(ArchivedMarkContext) === "shown" && exercise?.archived === true
  );
}
