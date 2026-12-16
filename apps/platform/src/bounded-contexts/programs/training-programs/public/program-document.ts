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

/** The coach's title for the version, else the client's first name on the standard title. */
export function documentTitleOf(
  storedTitle: string,
  clientFirstName: string,
): string {
  const title = storedTitle.trim();
  if (title !== "") return title;

  return clientFirstName.trim() === ""
    ? "Your training program"
    : `${clientFirstName.trim()}'s training program`;
}
