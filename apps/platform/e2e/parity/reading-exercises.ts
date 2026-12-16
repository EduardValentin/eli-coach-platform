import type { ProgramContent } from "~/bounded-contexts/programs/training-programs/domain/program";

import { ParityFailure } from "./parity-run";

type SampleExercise = { id: string; videoUrl?: string; archivedAt?: string };

/** Prototype ids of the exercise pages a reading client's run captures. */
export type ReadingExercisePicks = {
  video: string;
  noVideo: string;
  unused: string;
};

/** Every exercise the content uses, each once, in the order the plan stores them. */
export function usedExerciseIdsOf(content: ProgramContent): string[] {
  const ids = content.plan.blocks.flatMap((block) => [
    ...block.sessions.flatMap((session) => [
      ...session.warmUp.items.map((item) => item.exerciseId),
      ...session.rows.flatMap((row) => [row.exerciseId, ...row.substitutions]),
      ...session.coolDown.items.map((item) => item.exerciseId),
    ]),
    ...block.cardioSessions.flatMap((cardio) =>
      cardio.segments.flatMap((segment) =>
        segment.kind === "steady"
          ? [segment.exerciseId]
          : segment.items.map((item) => item.exerciseId),
      ),
    ),
  ]);

  return [...new Set(ids)];
}

/**
 * The first exercise the content uses that has a video (else the first it
 * uses, which then needs one uploaded), the first other one it uses without a
 * video, and the first library exercise it does not use and is not archived.
 */
export function readingExercisePicks(
  library: readonly SampleExercise[],
  content: ProgramContent,
): ReadingExercisePicks {
  const used = usedExerciseIdsOf(content);
  const byId = new Map(library.map((sample) => [sample.id, sample]));
  const hasVideo = (id: string) => Boolean(byId.get(id)?.videoUrl);
  const video = used.find(hasVideo) ?? used[0];
  const noVideo = used.find((id) => id !== video && !hasVideo(id));
  const unused = library.find(
    (sample) => !used.includes(sample.id) && !sample.archivedAt,
  )?.id;

  if (!video || !noVideo || !unused) {
    throw new ParityFailure(
      "The reading seed needs two exercises it uses and one library exercise it does not.",
    );
  }

  return { video, noVideo, unused };
}
