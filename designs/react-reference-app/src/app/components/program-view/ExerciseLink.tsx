import { linkVariants, type LinkReach } from '../ui/link';
import { cn } from '../ui/utils';
import { useExerciseHrefOf } from './exerciseLinks';
import { exerciseNameOf, type ExerciseLibrary } from './programView';

type ExerciseLinkProps = { exerciseId: string; exercisesById: ExerciseLibrary; reach?: LinkReach; className?: string };

export function ExerciseLink({ exerciseId, exercisesById, reach, className }: ExerciseLinkProps) {
  const hrefOf = useExerciseHrefOf();
  const exercise = exercisesById.get(exerciseId);
  const href = exercise && hrefOf(exercise);
  if (!exercise || href === null) return <span className={className}>{exerciseNameOf(exercise)}</span>;
  return (
    <a href={href} className={cn(linkVariants({ variant: 'inline', reach }), 'relative hit-area', className)}>
      {exercise.name}
    </a>
  );
}
