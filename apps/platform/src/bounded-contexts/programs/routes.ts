import {
  checkInFormsApiRoutes,
  checkInFormsClientRoutes,
} from "./check-in-forms/routes";
import {
  exerciseLibraryApiRoutes,
  exerciseLibraryCoachRoutes,
} from "./exercise-library/routes";
import {
  nutritionLibraryApiRoutes,
  nutritionLibraryCoachBuilderRoutes,
  nutritionLibraryCoachRoutes,
} from "./nutrition-library/routes";
import {
  trainingProgramsApiRoutes,
  trainingProgramsCoachRoutes,
} from "./training-programs/routes";

export const programsRoutes = {
  api: [
    ...checkInFormsApiRoutes,
    ...exerciseLibraryApiRoutes,
    ...nutritionLibraryApiRoutes,
    ...trainingProgramsApiRoutes,
  ],
  clientPortalShell: [...checkInFormsClientRoutes],
  coachPortal: [
    ...nutritionLibraryCoachBuilderRoutes,
    ...trainingProgramsCoachRoutes,
  ],
  coachPortalShell: [
    ...exerciseLibraryCoachRoutes,
    ...nutritionLibraryCoachRoutes,
  ],
};
