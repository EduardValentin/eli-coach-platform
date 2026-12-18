import { cn } from "~/shared/design-system/lib";

import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";
import { useDocumentWording } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/document-wording";
import { CHECK_IN_DAY_LABEL } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/check-in-day-note";
import {
  CheckInLabel,
  dayCellVariants,
  type DayKind,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/day-cell";
import type { WeekDay } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-view";
import {
  dayDateText,
  dayLengthOf,
  dayPlanName,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-wording";

import { DayTile } from "./day-tile";

type AgendaState = "planned" | "to-come";

const TO_COME = "Sessions to come";
const REST: WeekDay["plan"] = { kind: "rest" };

const NAME_CLASS: Record<DayKind, string> = {
  session: "font-semibold text-text-primary sheet:group-hover/day:underline",
  cardio:
    "phone:font-medium phone:text-training-recovery-ink sheet:font-semibold sheet:text-text-primary sheet:group-hover/day:underline",
  rest: "text-text-secondary sheet:font-medium",
};

const LENGTH_INK: Record<DayKind, string> = {
  session: "text-text-secondary",
  cardio: "phone:text-training-recovery-ink sheet:text-text-secondary",
  rest: "text-text-secondary",
};

type SpokenParts = { name: string; length: string | undefined };

function spokenDay(
  day: WeekDay,
  { name, length }: SpokenParts,
  dates: DocumentWording["dates"],
): string {
  return [
    dayDateText(day, dates),
    name,
    ...(day.checkIn ? [CHECK_IN_DAY_LABEL.toLowerCase()] : []),
    ...(length ? [length] : []),
  ].join(", ");
}

type AgendaDayProps = { day: WeekDay; name: string; href: string | undefined };

/** One element per day: a row on a phone, and on the sheet a tile over a caption whose name and length line up across the week. */
function AgendaDay({ day, name, href }: AgendaDayProps) {
  const { dates } = useDocumentWording();
  const { kind } = day.plan;
  const length = dayLengthOf(day.plan);
  const Entry = href ? "a" : "div";

  return (
    <Entry className={dayCellVariants({ variant: "agenda", kind })} href={href}>
      <DayTile className="phone:contents" day={day} />
      <span
        aria-hidden="true"
        className="grid min-w-0 content-start gap-0.5 break-words phone:col-start-3 phone:row-start-1 phone:text-base phone:leading-snug sheet:mt-[1.8mm]"
      >
        <span
          className={cn(
            "sheet:line-clamp-2 sheet:text-document-note",
            NAME_CLASS[kind],
          )}
        >
          {name}
        </span>
        {day.checkIn && <CheckInLabel className="sheet:hidden" />}
      </span>
      {length && (
        <span
          aria-hidden="true"
          className={cn(
            "tabular-nums phone:col-start-4 phone:row-start-1 phone:text-sm phone:whitespace-nowrap sheet:mt-[0.4mm] sheet:text-document-note",
            LENGTH_INK[kind],
          )}
        >
          {length.shown}
        </span>
      )}
      <span className="sr-only">
        {spokenDay(day, { name, length: length?.spoken }, dates)}
      </span>
    </Entry>
  );
}

type WeekAgendaProps = {
  days: readonly WeekDay[];
  state?: AgendaState;
  hrefOf?: (day: WeekDay) => string | undefined;
};

export function WeekAgenda({
  days,
  state = "planned",
  hrefOf,
}: WeekAgendaProps) {
  const toCome = state === "to-come";

  return (
    <ol
      aria-label="Days of the week"
      className="grid gap-2 sheet:grid-cols-7 sheet:gap-x-(--week-column-gap) sheet:gap-y-0"
    >
      {days.map((day) => (
        <li
          className="grid sheet:row-span-3 sheet:grid-rows-subgrid print:break-inside-avoid"
          key={day.weekday}
        >
          <AgendaDay
            day={toCome ? { ...day, plan: REST } : day}
            href={toCome ? undefined : hrefOf?.(day)}
            name={toCome ? TO_COME : dayPlanName(day.plan)}
          />
        </li>
      ))}
    </ol>
  );
}
