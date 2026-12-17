import { Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

import { buttonVariants } from "~/shared/design-system/primitives";

import { exerciseEditorPath } from "~/bounded-contexts/programs/exercise-library/public/paths";
import type { LibraryExercise } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { ExerciseHrefOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/exercise-links";

function ExerciseLibraryLink({ exercise }: { exercise: LibraryExercise }) {
  return (
    <div className="flex justify-end">
      <Link
        className={buttonVariants({ size: "sm", variant: "outline" })}
        to={exerciseEditorPath(exercise.id)}
      >
        <Pencil aria-hidden="true" />
        Edit in exercise library
      </Link>
    </div>
  );
}

export function libraryLinkFooter(exercise: LibraryExercise): ReactNode {
  if (exercise.archived) return null;

  return <ExerciseLibraryLink exercise={exercise} />;
}

/** An exercise's page in the library, at the address `addressOf` makes of its path; none for an archived exercise. */
export function libraryHrefOf(
  addressOf: (path: string) => string,
): ExerciseHrefOf {
  return (exercise) =>
    exercise.archived ? null : addressOf(exerciseEditorPath(exercise.id));
}
