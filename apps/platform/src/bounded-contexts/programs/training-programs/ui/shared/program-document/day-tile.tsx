import {
  cn,
  DOCUMENT_EYEBROW_CLASS,
  DOCUMENT_FIGURE_CLASS,
} from "~/shared/design-system/lib";

import { shortMonthText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { useDocumentWording } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/document-wording";
import { CheckInDot } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/check-in-dot";
import {
  dayCellVariants,
  KIND_GLYPH_CLASS,
  KIND_GLYPH_STROKE,
  KIND_ICON,
  KIND_META_CLASS,
  KIND_NAME_CLASS,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/day-cell";
import type { WeekDay } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-view";

/** One seventh of the sheet less the week row's gaps, so a day page's tile matches its tile in the week row. */
export const DAY_TILE_COLUMNS_CLASS =
  "sheet:grid-cols-[calc((100%-6*var(--week-column-gap))/7)_minmax(0,1fr)] sheet:gap-x-[4.5mm]";

/**
 * The printed day's square tile: weekday, date and glyph, read aloud by whatever names the day beside it.
 * In the week agenda on a phone it is `phone:contents`, and its parts take their places in the agenda row.
 */
export function DayTile({
  day,
  className,
}: {
  day: WeekDay;
  className?: string;
}) {
  const { dates } = useDocumentWording();
  const { kind } = day.plan;
  const Glyph = KIND_ICON[kind];
  const parts = day.date?.parts();

  return (
    <span
      aria-hidden="true"
      className={cn(dayCellVariants({ variant: "tile", kind }), className)}
    >
      <span className="grid phone:col-start-1 phone:row-start-1 phone:leading-tight sheet:contents">
        <span
          className={cn(
            "col-span-full",
            DOCUMENT_EYEBROW_CLASS,
            "phone:text-label",
            KIND_META_CLASS[kind],
          )}
        >
          {dates.weekdayAbbreviations[day.weekday]}
        </span>
        {parts && (
          <span
            className={cn(
              "col-span-full",
              DOCUMENT_FIGURE_CLASS,
              "phone:text-base",
              KIND_NAME_CLASS[kind],
            )}
          >
            {parts.day}
          </span>
        )}
      </span>
      {day.date && (
        <span
          className={cn(
            "text-document-note phone:hidden",
            KIND_META_CLASS[kind],
          )}
        >
          {shortMonthText(day.date, dates)}
        </span>
      )}
      <Glyph
        className={cn(
          "col-start-2 shrink-0 phone:row-start-1 phone:size-4.5 sheet:mb-[0.15em] sheet:size-4",
          KIND_GLYPH_CLASS[kind],
        )}
        strokeWidth={KIND_GLYPH_STROKE[kind]}
      />
      {day.checkIn && (
        <CheckInDot
          className="absolute top-(--tile-inset) right-(--tile-inset) phone:hidden"
          size="md"
        />
      )}
    </span>
  );
}
