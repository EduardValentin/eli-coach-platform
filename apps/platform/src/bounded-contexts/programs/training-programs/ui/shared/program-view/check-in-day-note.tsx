import { PlanCalendar } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { cn } from "~/shared/design-system/lib";

import { CheckInDot } from "./check-in-dot";

export const CHECK_IN_DAY_LABEL = "Check-in form day";

function checkInInstruction(weekOfPlan: number): string {
  const weeks = PlanCalendar.weeksCoveredByFormIn(weekOfPlan);
  if (weeks.length === 0) return "Send your form.";
  const logWeeks =
    weeks.length === 1 ? `week ${weeks[0]}` : `weeks ${weeks.join(" and ")}`;

  return `Send your form with photos of your log pages from ${logWeeks}.`;
}

type CheckInDayNoteSize = "viewer" | "document";

const SIZE_CLASS: Record<CheckInDayNoteSize, string> = {
  viewer: "text-sm",
  document: "text-document-table",
};

type CheckInDayNoteProps = { weekOfPlan: number; size?: CheckInDayNoteSize };

export function CheckInDayNote({
  weekOfPlan,
  size = "viewer",
}: CheckInDayNoteProps) {
  return (
    <p
      className={cn(
        "flex max-w-measure items-baseline gap-2 text-text-primary",
        SIZE_CLASS[size],
      )}
      data-parity="check-in-day"
    >
      <CheckInDot className="translate-y-[-0.05em]" size="md" />
      <span>
        <strong className="font-semibold">{`${CHECK_IN_DAY_LABEL}.`}</strong>{" "}
        {checkInInstruction(weekOfPlan)}
      </span>
    </p>
  );
}
