import type { Exercise } from '../context/TrainingContext';
import { currentVersion, type CardioSegment, type Program, type ProgramVersion, type Row } from './program';

export type ExerciseGuide = { exercise: Exercise; cues: string[]; swaps: Exercise[] };

type GuideInput = { exerciseId: string; library: readonly Exercise[]; program: Program | undefined };

function segmentExerciseIds(segment: CardioSegment): string[] {
  return segment.kind === 'steady' ? [segment.exerciseId] : segment.items.map(item => item.exerciseId);
}

function exerciseIdsOf(version: ProgramVersion): string[] {
  return version.content.plan.blocks.flatMap(block => [
    ...block.sessions.flatMap(session => [
      ...session.rows.flatMap(row => [row.exerciseId, ...row.substitutions]),
      ...session.warmUp.items.map(item => item.exerciseId),
      ...session.coolDown.items.map(item => item.exerciseId),
    ]),
    ...block.cardioSessions.flatMap(cardio => cardio.segments.flatMap(segmentExerciseIds)),
  ]);
}

function isUsedByPublishedVersion(program: Program | undefined, exerciseId: string): boolean {
  return (program?.versions ?? []).some(version => version.state !== 'draft' && exerciseIdsOf(version).includes(exerciseId));
}

function rowsOf(version: ProgramVersion | undefined, exerciseId: string): Row[] {
  if (!version) return [];
  return version.content.plan.blocks.flatMap(block =>
    block.sessions.flatMap(session => session.rows.filter(row => row.exerciseId === exerciseId)),
  );
}

function distinct(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function filled(texts: readonly string[]): string[] {
  return distinct(texts.map(text => text.trim()).filter(text => text.length > 0));
}

export function exerciseGuide({ exerciseId, library, program }: GuideInput): ExerciseGuide | null {
  const exercisesById = new Map(library.map(exercise => [exercise.id, exercise]));
  const exercise = exercisesById.get(exerciseId);
  if (!exercise || !isUsedByPublishedVersion(program, exerciseId)) return null;

  const rows = rowsOf(program && currentVersion(program), exerciseId);
  const programCues = filled(rows.map(row => row.cues));
  const swaps = distinct(rows.flatMap(row => row.substitutions))
    .filter(id => id !== exerciseId)
    .map(id => exercisesById.get(id))
    .filter((swap): swap is Exercise => swap !== undefined);

  return {
    exercise,
    cues: programCues.length > 0 ? programCues : filled([exercise.cues]),
    swaps,
  };
}
