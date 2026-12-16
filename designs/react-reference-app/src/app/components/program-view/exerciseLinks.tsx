import { createContext, useContext, type ReactNode } from 'react';
import type { Exercise } from '../../context/TrainingContext';
import { clientExerciseUrl } from '../../utils/exerciseLinks';

/** The address of the page an exercise's name leads to, or null when the viewer has none and the name is plain text. */
export type ExerciseHrefOf = (exercise: Exercise) => string | null;

const clientsExerciseHref: ExerciseHrefOf = exercise => clientExerciseUrl(exercise.id, window.location.origin);

const ExerciseLinksContext = createContext<ExerciseHrefOf>(clientsExerciseHref);

export function ExerciseLinksProvider({ hrefOf, children }: { hrefOf: ExerciseHrefOf; children: ReactNode }) {
  return <ExerciseLinksContext.Provider value={hrefOf}>{children}</ExerciseLinksContext.Provider>;
}

export function useExerciseHrefOf(): ExerciseHrefOf {
  return useContext(ExerciseLinksContext);
}
