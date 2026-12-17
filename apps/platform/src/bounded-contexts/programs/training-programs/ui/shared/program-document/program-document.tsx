import { cn } from "~/shared/design-system/lib";

import { parseTemplate } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-text";
import { isWritten } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-text-placement";
import type { WeekView } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-view";

import { BlockOpener } from "./block-opener";
import { CardioDayPage } from "./cardio-day-page";
import { DocumentCover } from "./document-cover";
import { DocumentGlance } from "./document-glance";
import { TitledProse } from "./document-prose";
import { DocumentReadingGuide } from "./document-reading-guide";
import type { DocumentReading } from "./document-reading";
import {
  isCardioDay,
  publicationWeek,
  samePrintedDay,
  trainingDays,
  weeksOfBlock,
} from "./document-weeks";
import { ExerciseLinksProvider, type ExerciseHrefOf } from "./exercise-links";
import { StrengthDayPage } from "./strength-day-page";
import { WeekOverviewPage } from "./week-overview-page";

/** An A4 sheet's width; the printed page's own size and margins live in the print stylesheet's `@page`, which cannot read a variable. */
export const DOCUMENT_SHEET_WIDTH_CLASS = "max-w-[210mm]";

/** `sheet:` also matches print and its rules sort after `print:`, so a print reset that must beat a `sheet:` class is marked important. */
const DOCUMENT_PRINT_CLASS =
  "print:max-w-none print:p-0! print:text-black print:[-webkit-print-color-adjust:exact] print:[print-color-adjust:exact] print:[&_:is(h2,h3,h4)]:break-after-avoid print:[&_p]:[orphans:3] print:[&_p]:[widows:3] print:[&_tbody]:break-inside-avoid print:[&_thead]:table-header-group";

type Chapter = { blockIndex: number; weeks: WeekView[] };

function chaptersOf(reading: DocumentReading): Chapter[] {
  const from = publicationWeek(reading);

  return reading.content.plan.blocks
    .map((_, blockIndex) => ({
      blockIndex,
      weeks: weeksOfBlock(reading, blockIndex, from),
    }))
    .filter((chapter) => chapter.weeks.length > 0);
}

function WeekPages({
  reading,
  week,
  earlier,
}: {
  reading: DocumentReading;
  week: WeekView;
  earlier: readonly WeekView[];
}) {
  return (
    <div className="space-y-document-section">
      <WeekOverviewPage reading={reading} week={week} />
      {trainingDays(week).map((day) =>
        isCardioDay(day) ? (
          <CardioDayPage
            day={day}
            key={day.weekday}
            reading={reading}
            week={week}
          />
        ) : (
          <StrengthDayPage
            day={day}
            key={day.weekday}
            reading={reading}
            sameSetsAs={samePrintedDay(earlier, { week, day })}
            week={week}
          />
        ),
      )}
    </div>
  );
}

function BlockChapter({
  reading,
  chapter,
}: {
  reading: DocumentReading;
  chapter: Chapter;
}) {
  return (
    <div className="space-y-document-section">
      <BlockOpener blockIndex={chapter.blockIndex} reading={reading} />
      {chapter.weeks.map((week, position) => (
        <WeekPages
          earlier={chapter.weeks.slice(0, position)}
          key={week.weekOfPlan}
          reading={reading}
          week={week}
        />
      ))}
    </div>
  );
}

/** A closing text without a title of its own is headed by its section's name. */
function ClosingSection({ title, text }: { title: string; text: string }) {
  if (!isWritten(text)) return null;

  return (
    <section
      aria-label={title}
      className="space-y-document-gap print:break-inside-avoid"
    >
      <TitledProse
        level={2}
        text={parseTemplate(text).title ? text : `**${title}**\n${text}`}
      />
    </section>
  );
}

function DocumentClosing({ reading }: { reading: DocumentReading }) {
  const { nutritionNotes, lifestyleNotes } = reading.content;
  if (!isWritten(nutritionNotes) && !isWritten(lifestyleNotes)) return null;

  return (
    <div className="space-y-document-section print:break-before-page">
      <ClosingSection text={nutritionNotes} title="Nutrition" />
      <ClosingSection text={lifestyleNotes} title="Lifestyle" />
    </div>
  );
}

export function ProgramDocument({
  reading,
  exerciseHrefOf,
}: {
  reading: DocumentReading;
  exerciseHrefOf: ExerciseHrefOf;
}) {
  return (
    <ExerciseLinksProvider hrefOf={exerciseHrefOf}>
      <article
        aria-label={`${reading.clientName} program`}
        className={cn(
          "mx-auto w-full space-y-document-section bg-surface-base px-4 pt-6 pb-10 text-document-body text-text-primary sheet:px-[16mm] sheet:pt-[12mm] sheet:pb-[18mm]",
          DOCUMENT_SHEET_WIDTH_CLASS,
          DOCUMENT_PRINT_CLASS,
        )}
        data-program-document
      >
        <DocumentCover reading={reading} />
        <DocumentGlance reading={reading} />
        <DocumentReadingGuide reading={reading} />
        {chaptersOf(reading).map((chapter) => (
          <BlockChapter
            chapter={chapter}
            key={chapter.blockIndex}
            reading={reading}
          />
        ))}
        <DocumentClosing reading={reading} />
      </article>
    </ExerciseLinksProvider>
  );
}
