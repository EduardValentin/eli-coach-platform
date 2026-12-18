import { createContext, useContext, type ReactNode } from "react";

import type { LibraryExercise } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { cn } from "~/shared/design-system/lib";
import {
  linkVariants,
  type LinkReach,
} from "~/shared/design-system/primitives";

import { useDocumentWording } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/document-wording";
import { exerciseNameOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";

/** The address of the page an exercise's name leads to, or null when the viewer has none and the name is plain text. */
export type ExerciseHrefOf = (exercise: LibraryExercise) => string | null;

const ExerciseLinksContext = createContext<ExerciseHrefOf>(() => null);

export function ExerciseLinksProvider({
  hrefOf,
  children,
}: {
  hrefOf: ExerciseHrefOf;
  children: ReactNode;
}) {
  return (
    <ExerciseLinksContext.Provider value={hrefOf}>
      {children}
    </ExerciseLinksContext.Provider>
  );
}

type ExerciseLinkProps = {
  exerciseId: string;
  exercisesById: ReadonlyMap<string, LibraryExercise>;
  reach?: LinkReach;
  className?: string;
};

export function ExerciseLink({
  exerciseId,
  exercisesById,
  reach,
  className,
}: ExerciseLinkProps) {
  const hrefOf = useContext(ExerciseLinksContext);
  const wording = useDocumentWording();
  const exercise = exercisesById.get(exerciseId);
  const href = exercise ? hrefOf(exercise) : null;
  if (!exercise || href === null) {
    return (
      <span className={className}>{exerciseNameOf(exercise, wording)}</span>
    );
  }

  return (
    <a
      className={cn(linkVariants({ variant: "underlined", reach }), className)}
      href={href}
    >
      {exercise.name}
    </a>
  );
}
