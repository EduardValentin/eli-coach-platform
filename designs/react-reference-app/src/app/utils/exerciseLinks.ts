const CLIENT_EXERCISES_PATH = '/portal/exercises';

export function clientExercisePath(exerciseId: string): string {
  return `${CLIENT_EXERCISES_PATH}/${encodeURIComponent(exerciseId)}`;
}

export function clientExerciseUrl(exerciseId: string, origin: string): string {
  return new URL(clientExercisePath(exerciseId), origin).href;
}

const COACH_EXERCISES_PATH = '/coach/training/exercises';

export function coachExercisePath(exerciseId: string): string {
  return `${COACH_EXERCISES_PATH}/${encodeURIComponent(exerciseId)}`;
}

export function coachExerciseUrl(exerciseId: string, origin: string): string {
  return new URL(coachExercisePath(exerciseId), origin).href;
}
