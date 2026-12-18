import {
  cn,
  DOCUMENT_NOTE_CLASS,
  DOCUMENT_SECTION_TITLE_CLASS,
} from "~/shared/design-system/lib";

import { documentWordingOf } from "~/bounded-contexts/programs/training-programs/public/document-wording";
import { parseTemplate } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-text";
import type { ProgramTextTarget } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  DocumentWordingProvider,
  useDocumentWording,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/document-wording";
import { blockSpan } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/plan-weeks";
import {
  planWeekAt,
  type WeekView,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-view";

import { BlockOpener } from "./block-opener";
import { CardioDayPage } from "./cardio-day-page";
import { DocumentCover } from "./document-cover";
import { useDocumentEditing } from "./document-editing";
import { DocumentGlance } from "./document-glance";
import { TitledProse } from "./document-prose";
import { DocumentReadingGuide } from "./document-reading-guide";
import type { DocumentReading } from "./document-reading";
import { DocumentTextSlot, useShowsText } from "./document-text-slot";
import {
  firstWeekOfBlock,
  isCardioDay,
  printsSamePages,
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

const NUTRITION: ProgramTextTarget = { kind: "version", key: "nutrition" };
const LIFESTYLE: ProgramTextTarget = { kind: "version", key: "lifestyle" };

/** The whole document, the texts that open and close the program, or one block's opener and first week. */
export type DocumentPart =
  | { kind: "whole" }
  | { kind: "program-wide" }
  | { kind: "block"; blockId: string };

type Chapter = { blockIndex: number; weeks: WeekView[] };

function chaptersOf(reading: DocumentReading, part: DocumentPart): Chapter[] {
  const { blocks } = reading.content.plan;
  if (part.kind === "program-wide") return [];
  if (part.kind === "block") {
    const blockIndex = blocks.findIndex((block) => block.id === part.blockId);
    if (blockIndex === -1) return [];

    return [
      {
        blockIndex,
        weeks: [planWeekAt(reading, firstWeekOfBlock(reading, blockIndex))],
      },
    ];
  }
  const from = publicationWeek(reading);

  return blocks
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

function weekSpanText(startWeek: number, endWeek: number): string {
  return startWeek === endWeek
    ? `Week ${startWeek}`
    : `Weeks ${startWeek}–${endWeek}`;
}

function weekListText(weeks: readonly number[]): string {
  const runs: { start: number; end: number }[] = [];
  for (const week of weeks) {
    const last = runs.at(-1);
    if (last && last.end === week - 1) last.end = week;
    else runs.push({ start: week, end: week });
  }
  if (runs.length === 1) return weekSpanText(runs[0].start, runs[0].end);

  return `Weeks ${runs.map(({ start, end }) => (start === end ? String(start) : `${start}–${end}`)).join(", ")}`;
}

const REPEATED_WEEKS = {
  pages: {
    one: "prints the same pages with its own dates.",
    many: "print the same pages with their own dates.",
  },
  sessions: {
    one: "prints the same sessions with its own dates and targets.",
    many: "print the same sessions with their own dates and targets.",
  },
} as const;

function repeatedWeeksSentence(
  weeks: readonly number[],
  repeats: keyof typeof REPEATED_WEEKS,
): string {
  if (weeks.length === 0) return "";
  const verb = REPEATED_WEEKS[repeats][weeks.length === 1 ? "one" : "many"];

  return `${weekListText(weeks)} ${verb}`;
}

/** A block's part prints its first week only, so a line names the later weeks and what they repeat of it. */
function RepeatedWeeksNote({
  reading,
  blockIndex,
}: {
  reading: DocumentReading;
  blockIndex: number;
}) {
  const { startWeek, endWeek } = blockSpan(
    reading.content.plan.blocks,
    blockIndex,
  );
  if (endWeek === startWeek) return null;
  const first = planWeekAt(reading, startWeek);
  const later = weeksOfBlock(reading, blockIndex, startWeek + 1);
  const same = later
    .filter((week) => printsSamePages(week, first))
    .map((week) => week.weekOfPlan);
  const own = later
    .map((week) => week.weekOfPlan)
    .filter((week) => !same.includes(week));
  const text = [
    repeatedWeeksSentence(same, "pages"),
    repeatedWeeksSentence(own, "sessions"),
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <p
      className={cn(
        DOCUMENT_NOTE_CLASS,
        "border-t border-border-subtle pt-document-gap",
      )}
    >
      {text}
    </p>
  );
}

function BlockChapter({
  reading,
  chapter,
  part,
}: {
  reading: DocumentReading;
  chapter: Chapter;
  part: DocumentPart;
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
      {part.kind === "block" && (
        <RepeatedWeeksNote blockIndex={chapter.blockIndex} reading={reading} />
      )}
    </div>
  );
}

/** A closing text without a title of its own is headed by its section's name. */
function ClosingSection({
  reading,
  target,
  title,
}: {
  reading: DocumentReading;
  target: ProgramTextTarget;
  title: string;
}) {
  if (!useShowsText(reading, target)) return null;

  return (
    <section aria-label={title} className="print:break-inside-avoid">
      <DocumentTextSlot
        className="space-y-document-gap"
        label={{
          text: title,
          level: 2,
          className: DOCUMENT_SECTION_TITLE_CLASS,
        }}
        reading={reading}
        target={target}
      >
        {(text) => (
          <TitledProse
            level={2}
            text={parseTemplate(text).title ? text : `**${title}**\n${text}`}
          />
        )}
      </DocumentTextSlot>
    </section>
  );
}

function DocumentClosing({ reading }: { reading: DocumentReading }) {
  const showsNutrition = useShowsText(reading, NUTRITION);
  const showsLifestyle = useShowsText(reading, LIFESTYLE);
  const { closing } = useDocumentWording();
  if (!showsNutrition && !showsLifestyle) return null;

  return (
    <div className="space-y-document-section print:break-before-page">
      <ClosingSection
        reading={reading}
        target={NUTRITION}
        title={closing.nutrition}
      />
      <ClosingSection
        reading={reading}
        target={LIFESTYLE}
        title={closing.lifestyle}
      />
    </div>
  );
}

export function ProgramDocument({
  reading,
  exerciseHrefOf,
  part = { kind: "whole" },
}: {
  reading: DocumentReading;
  exerciseHrefOf: ExerciseHrefOf;
  part?: DocumentPart;
}) {
  const editing = useDocumentEditing();
  const showsProgramWide = part.kind !== "block";
  const wording = documentWordingOf(reading.language);

  return (
    <ExerciseLinksProvider hrefOf={exerciseHrefOf}>
      <DocumentWordingProvider language={wording.language}>
        <article
          aria-label={wording.cover.documentLabel(reading.clientName)}
          className={cn(
            "mx-auto w-full space-y-document-section bg-surface-base px-4 pb-10 text-document-body text-text-primary sheet:px-[16mm] sheet:pb-[18mm]",
            showsProgramWide ? "pt-6 sheet:pt-[12mm]" : "pt-10 sheet:pt-[18mm]",
            { relative: editing !== null },
            DOCUMENT_SHEET_WIDTH_CLASS,
            DOCUMENT_PRINT_CLASS,
          )}
          data-program-document
          lang={wording.language}
        >
          {showsProgramWide && (
            <>
              <DocumentCover reading={reading} />
              <DocumentGlance
                reading={reading}
                weeks={part.kind === "whole" ? "anchored" : "plain"}
              />
              <DocumentReadingGuide reading={reading} />
            </>
          )}
          {chaptersOf(reading, part).map((chapter) => (
            <BlockChapter
              chapter={chapter}
              key={chapter.blockIndex}
              part={part}
              reading={reading}
            />
          ))}
          {showsProgramWide && <DocumentClosing reading={reading} />}
        </article>
      </DocumentWordingProvider>
    </ExerciseLinksProvider>
  );
}
