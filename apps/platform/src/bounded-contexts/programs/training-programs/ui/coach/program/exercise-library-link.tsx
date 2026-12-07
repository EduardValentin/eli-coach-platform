import { Pencil } from "lucide-react";
import { Link } from "react-router";

import { buttonVariants } from "~/shared/design-system/primitives";

import { exerciseEditorPath } from "~/bounded-contexts/programs/exercise-library/public/paths";
import type { LibraryExercise } from "~/bounded-contexts/programs/training-programs/public/program-editing";

export function ExerciseLibraryLink({
  exercise,
}: {
  exercise: LibraryExercise;
}) {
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
