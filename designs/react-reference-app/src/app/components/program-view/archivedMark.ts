import { createContext, useContext } from 'react';
import type { Exercise } from '../../context/TrainingContext';

/** The coach sees which exercises are archived in her library; the client never does. */
export type ArchivedMark = 'shown' | 'hidden';

export const ArchivedMarkContext = createContext<ArchivedMark>('shown');

export function useShowsArchivedMark(exercise: Exercise | undefined): boolean {
  const mark = useContext(ArchivedMarkContext);
  return mark === 'shown' && exercise?.archivedAt !== undefined;
}
