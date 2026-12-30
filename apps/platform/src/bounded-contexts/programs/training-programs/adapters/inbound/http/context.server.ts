import { createContext, type RouterContext } from "react-router";

import type { OwnProgramController } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/client/own-program-controller.server";
import type { CoachProgramController } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/coach-program-controller.server";
import type { OwnFormulasController } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/own-formulas-controller.server";

export type TrainingProgramsFeature = {
  coachProgramController: CoachProgramController;
  ownFormulasController: OwnFormulasController;
  ownProgramController: OwnProgramController;
};

export const trainingProgramsContext: RouterContext<TrainingProgramsFeature> =
  createContext<TrainingProgramsFeature>();
