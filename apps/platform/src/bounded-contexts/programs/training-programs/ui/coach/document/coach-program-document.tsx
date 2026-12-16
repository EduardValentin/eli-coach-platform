import { FilePen, FileX } from "lucide-react";

import { useCalendarDayTimeZone } from "~/shared/design-system/lib";

import { exerciseEditorPath } from "~/bounded-contexts/programs/exercise-library/public/paths";
import { programPagePath } from "~/bounded-contexts/programs/training-programs/public/paths";
import type { CoachProgramDocumentView } from "~/bounded-contexts/programs/training-programs/public/program-document";

import { documentReadingOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/document-reading";
import type { ExerciseHrefOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/exercise-links";
import {
  ProgramDocumentPage,
  ProgramDocumentUnavailable,
  type BackTo,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/program-document-page";

type DraftDocument = Extract<CoachProgramDocumentView, { state: "draft" }>;

function draftDescription({
  coachingEnded,
  versionNumber,
}: DraftDocument): string {
  const draft = `Version ${versionNumber} is still a draft.`;

  return coachingEnded
    ? draft
    : `${draft} Publish it and its document is ready to print.`;
}

function libraryHrefOf(appAddress: string): ExerciseHrefOf {
  return (exercise) =>
    exercise.archived ? null : appAddress + exerciseEditorPath(exercise.id);
}

export function CoachProgramDocument({
  view,
}: {
  view: CoachProgramDocumentView;
}) {
  const timeZone = useCalendarDayTimeZone();
  const programPath = programPagePath(view.client.clientId);
  const programLabel = `${view.client.firstName}'s program`;
  const back: BackTo = {
    backTo: programPath,
    backLabel: `Back to ${programLabel}`,
  };

  switch (view.state) {
    case "document":
      return (
        <ProgramDocumentPage
          {...back}
          exerciseHrefOf={libraryHrefOf(view.document.appAddress)}
          reading={documentReadingOf(view.document, timeZone)}
        />
      );
    case "draft":
      return (
        <ProgramDocumentUnavailable
          {...back}
          description={draftDescription(view)}
          icon={FilePen}
          title="A draft gets its document when you publish it"
          way={{ to: programPath, label: back.backLabel }}
        />
      );
    case "unavailable":
      return (
        <ProgramDocumentUnavailable
          {...back}
          description="The link may be out of date. The program lists every version and its document."
          icon={FileX}
          title="This version isn't available"
          way={{ to: programPath, label: `Go to ${programLabel}` }}
        />
      );
  }
}
