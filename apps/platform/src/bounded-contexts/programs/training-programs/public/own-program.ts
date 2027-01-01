import type {
  ProgramPlanView,
  ProgramReadingView,
  VersionNutritionView,
} from "~/bounded-contexts/programs/training-programs/public/program-page";

export type OwnProgramView =
  | { state: "awaiting" }
  | {
      state: "published";
      plan: ProgramPlanView;
      reading: ProgramReadingView;
      versions: { number: number; publishedAt: string; changeNote: string }[];
      whatChanged: { versionNumber: number; changeNote: string } | null;
      nutrition: VersionNutritionView[];
    };

export type OwnProgramState = OwnProgramView["state"];
