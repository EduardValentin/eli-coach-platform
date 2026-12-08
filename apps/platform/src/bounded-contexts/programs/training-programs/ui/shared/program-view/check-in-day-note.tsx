import { CheckInDot } from "./check-in-dot";

export const CHECK_IN_DAY_LABEL = "Check-in form day";

/** A form covers the two weeks before it, as form days fall every 14 days. */
const CHECK_IN_INTERVAL_WEEKS = 2;

function checkInInstruction(weekOfPlan: number): string {
  const weeks = Array.from(
    { length: CHECK_IN_INTERVAL_WEEKS },
    (_, offset) => weekOfPlan - CHECK_IN_INTERVAL_WEEKS + offset,
  ).filter((week) => week >= 1);
  if (weeks.length === 0) return "Send your form.";
  const logWeeks =
    weeks.length === 1 ? `week ${weeks[0]}` : `weeks ${weeks.join(" and ")}`;

  return `Send your form with photos of your log pages from ${logWeeks}.`;
}

export function CheckInDayNote({ weekOfPlan }: { weekOfPlan: number }) {
  return (
    <p
      className="flex max-w-measure items-baseline gap-2 text-sm text-text-primary"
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
