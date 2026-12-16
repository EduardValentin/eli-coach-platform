import { useMemo } from 'react';
import { useClientJourneys } from '../context/ClientJourneyContext';
import { usePrograms } from '../context/ProgramContext';
import { useTraining } from '../context/TrainingContext';
import { exerciseGuide, type ExerciseGuide } from '../domain/exerciseGuide';

export function useExerciseGuide(exerciseId: string): ExerciseGuide | null {
  const { exercises } = useTraining();
  const { programFor } = usePrograms();
  const { demoJourney } = useClientJourneys();
  const program = programFor(demoJourney.callId);

  return useMemo(() => exerciseGuide({ exerciseId, library: exercises, program }), [exerciseId, exercises, program]);
}
