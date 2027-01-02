import { relative } from "@react-router/dev/routes";

import {
  PROGRAM_SETUP_ROUTE_SEGMENT,
  TRAINING_PROGRAMS_API_PATHS,
} from "./public/paths";

const { route } = relative(import.meta.dirname);

export const trainingProgramsCoachRoutes = [
  route(
    PROGRAM_SETUP_ROUTE_SEGMENT,
    "./ui/coach/program/program-setup-page.tsx",
  ),
];

export const trainingProgramsApiRoutes = [
  route(
    TRAINING_PROGRAMS_API_PATHS.programDraft.slice(1),
    "./adapters/inbound/http/coach/program-draft.ts",
  ),
  route(
    TRAINING_PROGRAMS_API_PATHS.programPublication.slice(1),
    "./adapters/inbound/http/coach/program-publication.ts",
  ),
  route(
    TRAINING_PROGRAMS_API_PATHS.programDraftDiscard.slice(1),
    "./adapters/inbound/http/coach/program-draft-discard.ts",
  ),
  route(
    TRAINING_PROGRAMS_API_PATHS.programVersionStart.slice(1),
    "./adapters/inbound/http/coach/program-version-start.ts",
  ),
  route(
    TRAINING_PROGRAMS_API_PATHS.ownFormulas.slice(1),
    "./adapters/inbound/http/coach/own-formulas.ts",
  ),
  route(
    TRAINING_PROGRAMS_API_PATHS.ownFormula.slice(1),
    "./adapters/inbound/http/coach/own-formula.ts",
  ),
  route(
    TRAINING_PROGRAMS_API_PATHS.ownExerciseVideo.slice(1),
    "./adapters/inbound/http/client/own-exercise-video.ts",
  ),
  route(
    TRAINING_PROGRAMS_API_PATHS.ownRecipePhoto.slice(1),
    "./adapters/inbound/http/client/own-recipe-photo.ts",
  ),
  route(
    TRAINING_PROGRAMS_API_PATHS.ownWhatChangedDismissal.slice(1),
    "./adapters/inbound/http/client/own-what-changed-dismissal.ts",
  ),
  route(
    TRAINING_PROGRAMS_API_PATHS.ownRecipeSwap.slice(1),
    "./adapters/inbound/http/client/own-recipe-swap.ts",
  ),
];
