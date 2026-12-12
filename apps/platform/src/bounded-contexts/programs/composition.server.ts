import type { MiddlewareFunction } from "react-router";

import { exerciseLibraryContext } from "~/bounded-contexts/programs/exercise-library/adapters/inbound/http/context.server";
import {
  composeExerciseLibraryFacades,
  composeExerciseLibraryFeature,
  composeExerciseVideoFiles,
} from "~/bounded-contexts/programs/exercise-library/composition.server";
import type { ExerciseVideosConfig } from "~/bounded-contexts/programs/exercise-library/config.server";
import { nutritionLibraryContext } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/context.server";
import {
  composeNutritionLibraryFeature,
  composeRecipePhotoFiles,
} from "~/bounded-contexts/programs/nutrition-library/composition.server";
import type { RecipePhotosConfig } from "~/bounded-contexts/programs/nutrition-library/config.server";
import { trainingProgramsContext } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/context.server";
import { composeTrainingProgramsFeature } from "~/bounded-contexts/programs/training-programs/composition.server";
import type { ClientBellFacade } from "~/bounded-contexts/clients/public/client-bell-facade";
import type { CheckInWeekdayFacade } from "~/bounded-contexts/clients/public/check-in-weekday-facade";
import type { ClientCoachingFacade } from "~/bounded-contexts/clients/public/client-coaching-facade";
import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";
import type { CoachingEndedFacade } from "~/bounded-contexts/sales/public/coaching-ended-facade";
import type { PaidPeriodFacade } from "~/bounded-contexts/sales/public/paid-period-facade";
import type { ProductEmailPort } from "~/shared/email/index.server";
import type { ProgramWorkStartFacade } from "~/bounded-contexts/sales/public/program-work-start-facade";

type ProgramsHandles = Omit<
  Parameters<typeof composeExerciseLibraryFeature>[0] &
    Parameters<typeof composeNutritionLibraryFeature>[0],
  | keyof ReturnType<typeof composeExerciseVideoFiles>
  | keyof ReturnType<typeof composeRecipePhotoFiles>
> & {
  appBasePath: string;
  checkInWeekdayFacade: CheckInWeekdayFacade;
  clientBellFacade: ClientBellFacade;
  clientCoachingFacade: ClientCoachingFacade;
  clientLookupFacade: Pick<ClientLookupFacade, "identityOf" | "reachOfSubject">;
  coachingEndedFacade: CoachingEndedFacade;
  contactEmail: string;
  exerciseVideosConfig: ExerciseVideosConfig;
  paidPeriodFacade: PaidPeriodFacade;
  productEmailPort: ProductEmailPort;
  programWorkStartFacade: ProgramWorkStartFacade;
  publicAppUrl: string;
  recipePhotosConfig: RecipePhotosConfig;
};

export type ProgramsComposition = {
  middleware: MiddlewareFunction<Response>;
};

export function composePrograms(handles: ProgramsHandles): ProgramsComposition {
  const exerciseVideoFiles = composeExerciseVideoFiles(
    handles.exerciseVideosConfig,
  );
  const exerciseLibrary = composeExerciseLibraryFeature({
    ...handles,
    ...exerciseVideoFiles,
  });
  const nutritionLibrary = composeNutritionLibraryFeature({
    ...handles,
    ...composeRecipePhotoFiles(handles.recipePhotosConfig),
  });
  const trainingPrograms = composeTrainingProgramsFeature({
    ...handles,
    ...composeExerciseLibraryFacades({
      database: handles.database,
      ...exerciseVideoFiles,
    }).handles,
  });

  return {
    middleware: ({ context }, next) => {
      context.set(exerciseLibraryContext, exerciseLibrary);
      context.set(nutritionLibraryContext, nutritionLibrary);
      context.set(trainingProgramsContext, trainingPrograms);
      return next();
    },
  };
}
