import type { Exercise } from '../context/TrainingContext';

function byName(one: Exercise, other: Exercise): number {
  return one.name.localeCompare(other.name, undefined, { sensitivity: 'base' });
}

function byId(one: Exercise, other: Exercise): number {
  if (one.id === other.id) return 0;
  return one.id < other.id ? -1 : 1;
}

/** Her library in the order production's repository lists it, which is the order "first" means for suggested exercises. */
export function inLibraryOrder(library: readonly Exercise[]): Exercise[] {
  return [...library].sort((one, other) => byName(one, other) || byId(one, other));
}
