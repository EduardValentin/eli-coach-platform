import { createContext, type RouterContext } from "react-router";

import type { OwnProgramController } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/client/own-program-controller.server";
import type { CoachProgramController } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/coach-program-controller.server";

export type TrainingProgramsFeature = {
  coachProgramController: CoachProgramController;
  ownProgramController: OwnProgramController;
};

export const trainingProgramsContext: RouterContext<TrainingProgramsFeature> =
  createContext<TrainingProgramsFeature>();
