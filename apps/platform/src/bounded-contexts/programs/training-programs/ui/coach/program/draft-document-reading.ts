import { planPublishedAt } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { presentPublishedPlan } from "~/bounded-contexts/programs/training-programs/public/program-page";

import {
  documentReadingOf,
  type DocumentReading,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/document-reading";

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
): DocumentReading {
  const plan = presentPublishedPlan({
    plan: planPublishedAt(
      {
        versionNumber: view.versionNumber,
        content: draft.content,
        dayOne: view.dayOne === null ? null : new Date(view.dayOne),
      },
      new Date(now),
    ),
    checkInWeekday: view.checkInWeekday,
  });

  return {
    ...documentReadingOf({
      plan,
      reading: {
        content: draft.content,
        guideTexts: draft.guideTexts,
        level: draft.level,
        language: draft.language,
        libraryExercises: view.libraryExercises,
      },
      changeNote: draft.changeNote,
      clientName: clientName(view.client),
      clientFirstName: view.client.firstName,
    }),
    issue: "draft",
  };
}
