import type { CalendarDay } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { ProgramDocumentContent } from "~/bounded-contexts/programs/training-programs/public/program-document";
import { calendarDayOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import {
  planReadingOf,
  type PlanReading,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-reading";

/** The document is the same for every viewer, wherever she is, so it dates the plan in one zone. */
const DOCUMENT_TIME_ZONE = "UTC";

export type DocumentReading = PlanReading & {
  publishedOn: CalendarDay;
  clientName: string;
  clientFirstName: string;
};

export function documentReadingOf({
  plan,
  reading,
  clientName,
  clientFirstName,
}: ProgramDocumentContent): DocumentReading {
  return {
    ...planReadingOf({ plan, reading }, DOCUMENT_TIME_ZONE),
    publishedOn: calendarDayOf(plan.publishedAt, DOCUMENT_TIME_ZONE),
    clientName,
    clientFirstName,
  };
}
