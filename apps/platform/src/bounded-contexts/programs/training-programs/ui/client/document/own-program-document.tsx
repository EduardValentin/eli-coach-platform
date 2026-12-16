import { ClipboardList, FileX } from "lucide-react";

import { useCalendarDayTimeZone } from "~/shared/design-system/lib";

import {
  CLIENT_PROGRAM_PATH,
  ownExercisePath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { OwnProgramDocumentView } from "~/bounded-contexts/programs/training-programs/public/program-document";

import { documentReadingOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/document-reading";
import type { ExerciseHrefOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/exercise-links";
import {
  ProgramDocumentPage,
  ProgramDocumentUnavailable,
  type BackTo,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/program-document-page";

const BACK: BackTo = {
  backTo: CLIENT_PROGRAM_PATH,
  backLabel: "Back to your program",
};

function ownExerciseHrefOf(appAddress: string): ExerciseHrefOf {
  return (exercise) => appAddress + ownExercisePath(exercise.id);
}

export function OwnProgramDocument({
  view,
  awaitedText,
}: {
  view: OwnProgramDocumentView;
  awaitedText: string;
}) {
  const timeZone = useCalendarDayTimeZone();

  switch (view.state) {
    case "document":
      return (
        <ProgramDocumentPage
          {...BACK}
          exerciseHrefOf={ownExerciseHrefOf(view.document.appAddress)}
          reading={documentReadingOf(view.document, timeZone)}
        />
      );
    case "awaiting":
      return (
        <ProgramDocumentUnavailable
          {...BACK}
          description={awaitedText}
          icon={ClipboardList}
          title="Your program is on its way"
          way={{ to: CLIENT_PROGRAM_PATH, label: BACK.backLabel }}
        />
      );
    case "unavailable":
      return (
        <ProgramDocumentUnavailable
          {...BACK}
          description="The link may be out of date. Your program shows the versions you can download."
          icon={FileX}
          title="This version isn't available"
          way={{ to: CLIENT_PROGRAM_PATH, label: "Go to your program" }}
        />
      );
  }
}
