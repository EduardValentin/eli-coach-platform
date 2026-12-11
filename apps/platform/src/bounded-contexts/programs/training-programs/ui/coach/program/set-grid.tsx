import { CAPTION_CLASS, cn } from "~/shared/design-system/lib";

import type { ResolvedWeek } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  DisclosureContent,
  TextDisclosureGroup,
  useDisclosureOpen,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/text-disclosure";

import { ChangedMark } from "./changed-mark";
import {
  FIRST_WEEK,
  frameOf,
  LEAD_TRACK,
  legendOf,
  weekValue,
  type Frame,
  type SetGridProps,
} from "./set-grid-frame";
import { WeekHeader } from "./set-grid-week";

type WeekItemProps = { frame: Frame; week: ResolvedWeek };

function WeekItem({ frame, week }: WeekItemProps) {
  const open = useDisclosureOpen(weekValue(week.week));
  const previousOpen = useDisclosureOpen(weekValue(week.week - 1));

  return (
    <li
      className={cn("-mx-2 py-1", {
        "border-t border-border-subtle":
          week.week !== FIRST_WEEK && !open && !previousOpen,
        "my-1 rounded-field bg-surface-base ring-1 ring-border-subtle": open,
      })}
      data-week={week.week}
    >
      <WeekHeader frame={frame} week={week} />
      <DisclosureContent value={weekValue(week.week)}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 px-2 pt-2 pb-3" />
      </DisclosureContent>
    </li>
  );
}

export function SetGrid(props: SetGridProps) {
  const frame = frameOf(props);

  return (
    <div
      className={cn(
        "@container grid grid-cols-[minmax(0,1fr)] gap-3",
        LEAD_TRACK,
      )}
    >
      <TextDisclosureGroup type="multiple">
        <ul
          aria-label={`Sets for ${props.exerciseName}, week by week`}
          className="grid grid-cols-[minmax(0,1fr)]"
        >
          {frame.weeks.map((week) => (
            <WeekItem frame={frame} key={week.week} week={week} />
          ))}
        </ul>
      </TextDisclosureGroup>
      <p className={CAPTION_CLASS}>
        <ChangedMark className="mr-1.5 align-middle" placement="inline" />
        {legendOf(frame)}
      </p>
    </div>
  );
}
