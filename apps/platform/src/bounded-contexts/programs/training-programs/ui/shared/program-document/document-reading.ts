import type { ProgramDocumentContent } from "~/bounded-contexts/programs/training-programs/public/program-document";
import {
  programReadingOf,
  type ProgramReading,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-reading";

export type DocumentReading = ProgramReading & {
  clientName: string;
  clientFirstName: string;
};

/** A document is read as of its publication, so "today" is the day it was published. */
export function documentReadingOf(
  { plan, reading, clientName, clientFirstName }: ProgramDocumentContent,
  timeZone: string,
): DocumentReading {
  return {
    ...programReadingOf(
      { plan: { ...plan, now: plan.publishedAt }, reading },
      timeZone,
    ),
    clientName,
    clientFirstName,
  };
}
