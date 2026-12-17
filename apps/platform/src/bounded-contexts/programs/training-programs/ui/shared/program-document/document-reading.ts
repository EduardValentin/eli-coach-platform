import type { ProgramDocumentContent } from "~/bounded-contexts/programs/training-programs/public/program-document";
import {
  programReadingOf,
  type ProgramReading,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-reading";

export type DocumentReading = ProgramReading & {
  clientName: string;
  clientFirstName: string;
  changeNote: string;
  issue: "published" | "draft";
};

export function documentReadingOf(
  {
    plan,
    reading,
    changeNote,
    clientName,
    clientFirstName,
  }: ProgramDocumentContent,
  timeZone: string,
): DocumentReading {
  return {
    ...programReadingOf({ plan, reading }, timeZone),
    clientName,
    clientFirstName,
    changeNote,
    issue: "published",
  };
}
