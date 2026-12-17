import { createContext, useContext } from "react";

import type { LibraryExercise } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { TemplateParagraph } from "./program-text";
import type { Target } from "./targets";

/** How a row progresses: the coach's own rule as she wrote it, or the program's guide text. */
export type ProgressionReading =
  | { kind: "rule"; text: string }
  | { kind: "guide"; paragraphs: readonly TemplateParagraph[] };

export type ExerciseDetailContent = {
  exercise: LibraryExercise;
  targets: readonly Target[];
  cues: string;
  swaps: readonly LibraryExercise[];
  swapContext: string;
  progression: ProgressionReading | null;
};

type ExerciseDetailInput = Pick<ExerciseDetailContent, "targets"> &
  Partial<
    Pick<
      ExerciseDetailContent,
      "cues" | "swaps" | "swapContext" | "progression"
    >
  >;

export function exerciseDetailOf(
  exercise: LibraryExercise | undefined,
  input: ExerciseDetailInput,
): ExerciseDetailContent | null {
  if (!exercise) return null;

  return {
    cues: "",
    swaps: [],
    swapContext: "",
    progression: null,
    ...input,
    exercise,
  };
}

type OpenExerciseDetail = (
  detail: ExerciseDetailContent,
  opener: HTMLElement,
  swap?: LibraryExercise,
) => void;

export const ExerciseDetailContext = createContext<OpenExerciseDetail>(
  () => {},
);

export function useOpenExerciseDetail(): OpenExerciseDetail {
  return useContext(ExerciseDetailContext);
}
