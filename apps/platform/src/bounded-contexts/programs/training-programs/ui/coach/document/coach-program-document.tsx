import { FilePen, FileX } from "lucide-react";

import { useCalendarDayTimeZone } from "~/shared/design-system/lib";

import { programPagePath } from "~/bounded-contexts/programs/training-programs/public/paths";
import type { CoachProgramDocumentView } from "~/bounded-contexts/programs/training-programs/public/program-document";

import { documentReadingOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/document-reading";
import {
  ProgramDocumentPage,
  ProgramDocumentUnavailable,
  type BackTo,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/program-document-page";
import { libraryHrefOf } from "~/bounded-contexts/programs/training-programs/ui/coach/program/exercise-library-link";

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
          exerciseHrefOf={libraryHrefOf(
            (path) => view.document.appAddress + path,
          )}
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
