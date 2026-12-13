import { useCalendarDayTimeZone } from "~/shared/design-system/lib";

import type { OwnProgramView } from "~/bounded-contexts/programs/training-programs/public/own-program";

import { longDayMonthText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { programReadingOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-reading";
import { ProgramVersions } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-versions";
import {
  ProgramViewer,
  type UnwrittenBlock,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-viewer";
import { useUrlWeekSelection } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-selection";

type ClientProgramProps = {
  view: Extract<OwnProgramView, { state: "published" }>;
};

function unwrittenDescription({ name, start }: UnwrittenBlock): string {
  return `Your coach publishes each block before it starts. ${name} starts on ${longDayMonthText(start)}.`;
}

export function ClientProgram({ view }: ClientProgramProps) {
  const timeZone = useCalendarDayTimeZone();
  const selection = useUrlWeekSelection();

  return (
    <ProgramViewer
      archivedMark="hidden"
      planPlacement="after-week"
      planVoice="client"
      reading={programReadingOf(view, timeZone)}
      selection={selection}
      unwrittenDescription={unwrittenDescription}
      versions={
        <ProgramVersions
          action={() => null}
          publishedNumber={view.plan.versionNumber}
          states="hidden"
          versions={view.versions.length > 1 ? view.versions : []}
        />
      }
    />
  );
}
