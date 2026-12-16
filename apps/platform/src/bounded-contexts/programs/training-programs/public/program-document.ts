import type {
  ProgramPlanView,
  ProgramReadingView,
} from "~/bounded-contexts/programs/training-programs/public/program-page";

export type ProgramDocumentContent = {
  plan: ProgramPlanView;
  reading: ProgramReadingView;
  clientName: string;
  clientFirstName: string;
  /** The app's public address with its base path and no trailing slash, e.g. "https://evoa.example/eli-coach-platform". */
  appAddress: string;
};
