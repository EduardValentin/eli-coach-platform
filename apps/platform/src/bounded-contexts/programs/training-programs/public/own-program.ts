import type {
  ProgramPlanView,
  ProgramReadingView,
} from "~/bounded-contexts/programs/training-programs/public/program-page";

export type OwnProgramView =
  | { state: "awaiting" }
  | { state: "published"; plan: ProgramPlanView; reading: ProgramReadingView };

export type OwnProgramState = OwnProgramView["state"];
