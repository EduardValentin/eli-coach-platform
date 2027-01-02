import { useCalendarDayTimeZone } from "~/shared/design-system/lib";
import { buttonVariants } from "~/shared/design-system/primitives";
import { Download } from "lucide-react";
import { Link } from "react-router";

import type { OwnProgramView } from "~/bounded-contexts/programs/training-programs/public/own-program";

import {
  ownProgramDocumentPath,
  ownRecipePath,
} from "~/bounded-contexts/programs/training-programs/public/paths";

import { longDayMonthText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { programReadingOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-reading";
import { ProgramVersions } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-versions";
import {
  ProgramViewer,
  type UnwrittenBlock,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-viewer";
import { useUrlWeekSelection } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-selection";

import { useRecipeSwapping } from "./recipe-swapping";

type ClientProgramProps = {
  view: Extract<OwnProgramView, { state: "published" }>;
};

function unwrittenDescription({ name, start }: UnwrittenBlock): string {
  return `Your coach publishes each block before it starts. ${name} starts on ${longDayMonthText(start)}.`;
}

export function ClientProgram({ view }: ClientProgramProps) {
  const timeZone = useCalendarDayTimeZone();
  const selection = useUrlWeekSelection();
  const reading = programReadingOf(view, timeZone);
  const { recipeActions, chooserAndStatus } = useRecipeSwapping({
    reading,
    shown: selection,
  });

  return (
    <>
      <ProgramViewer
        archivedMark="hidden"
        planVoice="client"
        reading={reading}
        recipeActions={recipeActions}
        recipeAddress={(recipe) =>
          ownRecipePath({ ...recipe, week: selection.week })
        }
        selection={selection}
        unwrittenDescription={unwrittenDescription}
        versions={
          <ProgramVersions
            action={(version) => (
              <Link
                className={buttonVariants({ size: "sm", variant: "outline" })}
                to={ownProgramDocumentPath(version.number)}
              >
                <Download aria-hidden="true" />
                Download PDF
                <span className="sr-only">{`, version ${version.number}`}</span>
              </Link>
            )}
            publishedNumber={view.plan.versionNumber}
            states="hidden"
            versions={view.versions.length > 1 ? view.versions : []}
          />
        }
      />
      {chooserAndStatus}
    </>
  );
}
