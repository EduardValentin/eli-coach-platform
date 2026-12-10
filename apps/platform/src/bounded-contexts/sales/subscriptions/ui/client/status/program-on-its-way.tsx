import {
  formatDayMonth,
  useCalendarDayTimeZone,
} from "~/shared/design-system/lib";
import { EmptyState } from "~/shared/design-system/portal";
import {
  buttonVariants,
  cardVariants,
} from "~/shared/design-system/primitives";
import { ClipboardList } from "lucide-react";
import { Link } from "react-router";

import type { ProgramStatus } from "~/bounded-contexts/sales/subscriptions/public/program-status";

import {
  awaitedProgramLineOf,
  type AwaitedProgramLine,
} from "./program-status-copy";

type ProgramOnItsWayProps = {
  status: ProgramStatus | null;
  dashboardHref: string;
};

const DETAILS_ASKED_LINE =
  "Eli needs a few more details from you before she builds it. Your dashboard has what she asked.";

function awaitedTextOf(line: AwaitedProgramLine, timeZone: string): string {
  switch (line.kind) {
    case "details-asked":
      return DETAILS_ASKED_LINE;
    case "waiting":
      return `Eli starts working on your program on ${formatDayMonth(line.workStartsOn, timeZone)}, once your 14-day right of withdrawal has passed.`;
    case "standing":
      return line.text;
  }
}

export function ProgramOnItsWay({
  status,
  dashboardHref,
}: ProgramOnItsWayProps) {
  const timeZone = useCalendarDayTimeZone();
  const line = awaitedProgramLineOf(status);

  return (
    <div className={cardVariants({ variant: "panel" })}>
      <EmptyState
        action={
          line.kind === "details-asked" && (
            <Link
              className={buttonVariants({ variant: "primary" })}
              data-parity="go-to-dashboard"
              to={dashboardHref}
            >
              Go to your dashboard
            </Link>
          )
        }
        description={awaitedTextOf(line, timeZone)}
        descriptionParity="awaited-line"
        icon={ClipboardList}
        title="Your program is on its way"
      />
    </div>
  );
}
