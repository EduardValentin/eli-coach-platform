import { InlineWarning } from "~/shared/design-system/primitives";

import { BlockFilling } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { ProgramPlanView } from "~/bounded-contexts/programs/training-programs/public/program-page";

import { datedPlanOf } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-reading";

function daysText(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}

export function UpcomingBlockWarnings({
  plan,
  timeZone,
}: {
  plan: ProgramPlanView;
  timeZone: string;
}) {
  const { calendar, today } = datedPlanOf(plan, timeZone);
  const upcoming = BlockFilling.unfilledWithin14Days(
    plan.blocks,
    calendar,
    today,
  );

  if (upcoming.length === 0) return null;

  return (
    <ul className="grid gap-1.5">
      {upcoming.map(({ number, days }) => (
        <li key={number}>
          <InlineWarning>
            {`Block ${number} starts in ${daysText(days)}, not filled`}
          </InlineWarning>
        </li>
      ))}
    </ul>
  );
}
