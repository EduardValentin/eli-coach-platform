import { PlanCalendar } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";

import { cn } from "~/shared/design-system/lib";

import { CheckInDot } from "./check-in-dot";
import { useDocumentWording } from "./document-wording";

export const CHECK_IN_DAY_LABEL = ENGLISH_DOCUMENT_WORDING.checkIn.dayLabel;

function checkInInstruction(
  weekOfPlan: number,
  checkIn: DocumentWording["checkIn"],
): string {
  const weeks = PlanCalendar.weeksCoveredByFormIn(weekOfPlan);

  return weeks.length === 0 ? checkIn.sendForm : checkIn.sendFormWithLog(weeks);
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
  const { checkIn } = useDocumentWording();

  return (
    <p
      className={cn(
        "flex max-w-measure items-baseline gap-2 text-text-primary",
        SIZE_CLASS[size],
      )}
    >
      <CheckInDot className="translate-y-[-0.05em]" size="md" />
      <span>
        <strong className="font-semibold">{`${checkIn.dayLabel}.`}</strong>{" "}
        {checkInInstruction(weekOfPlan, checkIn)}
      </span>
    </p>
  );
}
