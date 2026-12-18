import { Fragment } from "react";

import {
  cn,
  DOCUMENT_CARD_TITLE_CLASS,
  DOCUMENT_EYEBROW_CLASS,
  DOCUMENT_SECTION_TITLE_CLASS,
  DOCUMENT_TERM_CLASS,
} from "~/shared/design-system/lib";
import { cardVariants } from "~/shared/design-system/primitives";

import {
  CardioEffort,
  guideText,
  hasCoolDown,
  type ProgramTextTarget,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { EffortKey } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/effort-key";
import { leadTerm } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/lead-ins";
import { PositionBadge } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/position-badge";
import type { TemplateParagraph } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-text";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";
import { useDocumentWording } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/document-wording";
import {
  readingGuide,
  rirTermRange,
  type ReadingGuide,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/reading-guide";
import { RirValue } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/rir-value";
import { SetMark } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/set-mark";
import { Emphasised } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/text-parts";

import {
  DocumentHeading,
  useDocumentEditing,
  type DocumentEditing,
} from "./document-editing";
import { LedProse } from "./document-prose";
import type { DocumentReading } from "./document-reading";
import { EDITED_TERM_ROWS_CLASS, Term, TermList } from "./document-terms";
import { DocumentTextSlot, useShowsAnyText } from "./document-text-slot";

const TERM_SEPARATOR_MARK = "—";
const LIST_DASH = /^—\s*/;
const TERM_SEPARATOR = /\s*[,/]\s*/;
const MARK_TERM = /^[A-D]\d?$/;
const HEADING_ID = "reading-guide-heading";
const TERM_MARK_CLASS = "ml-[0.45em] inline-flex align-middle";
const EDITED_LEGEND_TYPOGRAPHY = {
  body: cn(EDITED_TERM_ROWS_CLASS, "[&>h3]:mb-document-tight"),
  heading: DOCUMENT_CARD_TITLE_CLASS,
};
const EDITED_TERM_ROW_TYPOGRAPHY = {
  body: cn(
    EDITED_TERM_ROWS_CLASS,
    "sheet:[&:has(>h3)]:grid sheet:[&:has(>h3)]:grid-cols-[var(--document-term-column)_minmax(0,1fr)] sheet:[&:has(>h3)]:gap-x-(--document-term-gap) sheet:[&>h3]:row-start-1 sheet:[&:has(>h3)>:not(h3)]:col-start-2",
  ),
  heading: DOCUMENT_TERM_CLASS,
};

const LEGEND: ProgramTextTarget = { kind: "guide", key: "legend" };
const NO_WEIGHT: ProgramTextTarget = { kind: "guide", key: "noWeight" };

function LegendTerm({ term }: { term: string }) {
  const rir = rirTermRange(term);
  if (rir) {
    return (
      <>
        RIR
        <span className={TERM_MARK_CLASS}>
          <RirValue rir={rir} />
        </span>
      </>
    );
  }
  const marks = term.split(TERM_SEPARATOR);
  if (!marks.every((mark) => MARK_TERM.test(mark))) return term;

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 align-middle">
      {marks.map((mark, index) => (
        <Fragment key={mark}>
          {index > 0 && <span className="sr-only">, </span>}
          <PositionBadge label={mark} size="document" />
        </Fragment>
      ))}
    </span>
  );
}

function LegendTerms({
  rows,
  lang,
}: {
  rows: readonly TemplateParagraph[];
  lang?: "en";
}) {
  return (
    <TermList lang={lang}>
      {rows.map((paragraph) => {
        const term = leadTerm(paragraph);
        const description = paragraph.body.replace(LIST_DASH, "");

        return (
          <Term key={`${term}${description}`} term={<LegendTerm term={term} />}>
            <Emphasised text={description} />
          </Term>
        );
      })}
    </TermList>
  );
}

function MarkTerms({
  reading,
  guide,
}: {
  reading: DocumentReading;
  guide: ReadingGuide;
}) {
  const wording = useDocumentWording().readingGuide;
  const { blocks } = reading.content.plan;
  const intensities = CardioEffort.intensitiesOf(
    blocks.flatMap((block) => block.cardioSessions),
  );

  return (
    <TermList>
      {guide.noWeight.row === "own-row" && (
        <Term term={wording.noWeightTerm}>
          <DocumentTextSlot reading={reading} target={NO_WEIGHT}>
            {(text, lang) => <p lang={lang}>{text.trim()}</p>}
          </DocumentTextSlot>
        </Term>
      )}
      <Term
        term={
          <>
            {wording.warmUpSetTerm}
            <span aria-hidden="true" className={TERM_MARK_CLASS}>
              <SetMark kind="warm-up" number={1} size="document" />
            </span>
          </>
        }
      >
        {`${guide.warmUpSet.body} ${wording.warmUpSetLogText}`}
      </Term>
      {intensities.length > 0 && (
        <Term term={wording.effortTerm}>
          <EffortKey intensities={intensities} layout="term" />
        </Term>
      )}
    </TermList>
  );
}

function EverySessionRow({
  reading,
  target,
}: {
  reading: DocumentReading;
  target: ProgramTextTarget;
}) {
  return (
    <DocumentTextSlot
      leadSeparator={TERM_SEPARATOR_MARK}
      reading={reading}
      target={target}
      typography={EDITED_TERM_ROW_TYPOGRAPHY}
    >
      {(text, lang) => <LedProse lang={lang} text={text} />}
    </DocumentTextSlot>
  );
}

/** While she edits, the no-weight text keeps a row of its own, so it can be edited where it stands. */
function guideOf(
  reading: DocumentReading,
  editing: DocumentEditing | null,
  wording: DocumentWording["readingGuide"],
): ReadingGuide {
  const legend = guideText(reading, "legend");
  if (!editing) {
    return readingGuide(
      { legend, noWeight: guideText(reading, "noWeight") },
      wording,
    );
  }

  return {
    ...readingGuide({ legend, noWeight: "" }, wording),
    noWeight: { row: "own-row", text: guideText(reading, "noWeight").trim() },
  };
}

export function DocumentReadingGuide({
  reading,
}: {
  reading: DocumentReading;
}) {
  const wording = useDocumentWording().readingGuide;
  const guide = guideOf(reading, useDocumentEditing(), wording);
  const everySession: ProgramTextTarget[] = [
    { kind: "guide", key: "warmUp" },
    { kind: "guide", key: "progression" },
    ...(hasCoolDown(reading.content)
      ? [{ kind: "guide", key: "coolDown" } as const]
      : []),
    { kind: "guide", key: "lowEnergy" },
  ];

  const showsEverySession = useShowsAnyText(reading, everySession);

  return (
    <section
      aria-labelledby={HEADING_ID}
      className={cn(
        cardVariants({ variant: "quiet" }),
        "space-y-document-gap p-5 sheet:px-[6mm] sheet:py-[5mm] print:break-before-page print:break-inside-avoid",
      )}
    >
      <DocumentHeading
        className={DOCUMENT_SECTION_TITLE_CLASS}
        id={HEADING_ID}
        level={2}
      >
        {wording.heading}
      </DocumentHeading>
      <div className="space-y-document-gap">
        <DocumentTextSlot
          leadSeparator={TERM_SEPARATOR_MARK}
          reading={reading}
          target={LEGEND}
          typography={EDITED_LEGEND_TYPOGRAPHY}
        >
          {(_, lang) => <LegendTerms lang={lang} rows={guide.legend} />}
        </DocumentTextSlot>
        <MarkTerms guide={guide} reading={reading} />
      </div>
      {showsEverySession && (
        <div className="space-y-document-gap border-t border-border-subtle pt-document-gap">
          <p className={DOCUMENT_EYEBROW_CLASS}>{wording.everySession}</p>
          {everySession.map((target) => (
            <EverySessionRow
              key={target.key}
              reading={reading}
              target={target}
            />
          ))}
        </div>
      )}
    </section>
  );
}
