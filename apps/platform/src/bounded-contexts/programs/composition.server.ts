import type { MiddlewareFunction } from "react-router";

import { checkInFormsContext } from "~/bounded-contexts/programs/check-in-forms/adapters/inbound/http/context.server";
import { composeCheckInFormsFeature } from "~/bounded-contexts/programs/check-in-forms/composition.server";
import { exerciseLibraryContext } from "~/bounded-contexts/programs/exercise-library/adapters/inbound/http/context.server";
import {
  composeExerciseLibraryFacades,
  composeExerciseLibraryFeature,
  composeExerciseVideoFiles,
} from "~/bounded-contexts/programs/exercise-library/composition.server";
import type { ExerciseVideosConfig } from "~/bounded-contexts/programs/exercise-library/config.server";
import { nutritionLibraryContext } from "~/bounded-contexts/programs/nutrition-library/adapters/inbound/http/context.server";
import {
  composeNutritionLibraryFacades,
  composeNutritionLibraryFeature,
  composeRecipePhotoFiles,
} from "~/bounded-contexts/programs/nutrition-library/composition.server";
import type { RecipePhotosConfig } from "~/bounded-contexts/programs/nutrition-library/config.server";
import { trainingProgramsContext } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/context.server";
import {
  composeTrainingProgramsFacades,
  composeTrainingProgramsFeature,
} from "~/bounded-contexts/programs/training-programs/composition.server";
import type { ClientBellFacade } from "~/bounded-contexts/clients/public/client-bell-facade";
import type { ClientCoachingFacade } from "~/bounded-contexts/clients/public/client-coaching-facade";
import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";
import type { CoachBellFacade } from "~/bounded-contexts/clients/public/coach-bell-facade";
import type { WeeklyCheckInCallsFacade } from "~/bounded-contexts/clients/public/weekly-check-in-calls-facade";
import type { CoachingEndedFacade } from "~/bounded-contexts/sales/public/coaching-ended-facade";
import type { PaidPeriodFacade } from "~/bounded-contexts/sales/public/paid-period-facade";
import type { OpenSlotsFacade } from "~/bounded-contexts/scheduling/public/open-slots-facade";
import type { ProductEmailPort } from "~/shared/email/index.server";
import type { ClientMediaStoreConfig } from "~/shared/private-files/client-media-stores.server";
import type { ProgramWorkStartFacade } from "~/bounded-contexts/sales/public/program-work-start-facade";
import type { ScheduledWork } from "~/shared/runtime/scheduled-work.server";

type ProgramsHandles = Omit<
  Parameters<typeof composeExerciseLibraryFeature>[0] &
    Parameters<typeof composeNutritionLibraryFeature>[0],
  | keyof ReturnType<typeof composeExerciseVideoFiles>
  | keyof ReturnType<typeof composeRecipePhotoFiles>
> & {
  appBasePath: string;
  clientBellFacade: ClientBellFacade;
  clientCoachingFacade: ClientCoachingFacade;
  clientLookupFacade: Pick<
    ClientLookupFacade,
    "identityOf" | "reachOf" | "reachOfSubject"
  >;
  clientMediaConfig: ClientMediaStoreConfig;
  coachBellFacade: CoachBellFacade;
  coachEmail: string;
  coachingEndedFacade: CoachingEndedFacade;
  contactEmail: string;
  exerciseVideosConfig: ExerciseVideosConfig;
  openSlotsFacade: Pick<OpenSlotsFacade, "coachWeek">;
  paidPeriodFacade: PaidPeriodFacade;
  productEmailPort: ProductEmailPort;
  programWorkStartFacade: ProgramWorkStartFacade;
  publicAppUrl: string;
  recipePhotosConfig: RecipePhotosConfig;
  weeklyCheckInCallsFacade: WeeklyCheckInCallsFacade;
};

export type ProgramsComposition = {
  middleware: MiddlewareFunction<Response>;
  scheduledWork: ScheduledWork[];
};

export function composePrograms(handles: ProgramsHandles): ProgramsComposition {
  const exerciseVideoFiles = composeExerciseVideoFiles(
    handles.exerciseVideosConfig,
  );
  const exerciseLibrary = composeExerciseLibraryFeature({
    ...handles,
    ...exerciseVideoFiles,
  });
  const recipePhotoFiles = composeRecipePhotoFiles(handles.recipePhotosConfig);
  const nutritionLibrary = composeNutritionLibraryFeature({
    ...handles,
    ...recipePhotoFiles,
  });
  const trainingPrograms = composeTrainingProgramsFeature({
    ...handles,
    ...composeExerciseLibraryFacades({
      database: handles.database,
      ...exerciseVideoFiles,
    }).handles,
    ...composeNutritionLibraryFacades({
      database: handles.database,
      ...recipePhotoFiles,
    }).handles,
  });
  const checkInForms = composeCheckInFormsFeature({
    ...handles,
    ...composeTrainingProgramsFacades({ database: handles.database }).handles,
  });

  return {
    middleware: ({ context }, next) => {
      context.set(exerciseLibraryContext, exerciseLibrary);
      context.set(nutritionLibraryContext, nutritionLibrary);
      context.set(trainingProgramsContext, trainingPrograms);
      context.set(checkInFormsContext, checkInForms.feature);
      return next();
    },
    scheduledWork: checkInForms.scheduledWork,
  };
}
