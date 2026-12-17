import { planPublishedAt } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { presentProgramPlan } from "~/bounded-contexts/programs/training-programs/public/program-page";

import type { DocumentReading } from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/document-reading";
import { programReadingOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-reading";

import { clientName } from "./editor-top-bar";
import type { BuilderState, DraftView } from "./use-builder-state";

type DraftReadView = Pick<
  DraftView,
  "versionNumber" | "dayOne" | "checkInWeekday" | "client" | "libraryExercises"
>;

/** The draft as the client's document would print if it were published now. */
export function draftDocumentReadingOf(
  { draft, now }: Pick<BuilderState, "draft" | "now">,
  view: DraftReadView,
  timeZone: string,
): DocumentReading {
  const at = new Date(now);
  const plan = presentProgramPlan({
    plan: planPublishedAt(
      {
        versionNumber: view.versionNumber,
        content: draft.content,
        dayOne: view.dayOne === null ? null : new Date(view.dayOne),
      },
      at,
    ),
    checkInWeekday: view.checkInWeekday,
    now: at,
  });
  const reading = {
    content: draft.content,
    guideTexts: draft.guideTexts,
    level: draft.level,
    language: draft.language,
    libraryExercises: view.libraryExercises,
  };

  return {
    ...programReadingOf({ plan, reading }, timeZone),
    clientName: clientName(view.client),
    clientFirstName: view.client.firstName,
    changeNote: draft.changeNote,
    issue: "draft",
  };
}
