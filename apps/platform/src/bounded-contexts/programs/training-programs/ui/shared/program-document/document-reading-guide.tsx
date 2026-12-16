import { Fragment } from "react";

import {
  cn,
  DOCUMENT_EYEBROW_CLASS,
  DOCUMENT_SECTION_TITLE_CLASS,
} from "~/shared/design-system/lib";
import { cardVariants } from "~/shared/design-system/primitives";

import {
  CardioEffort,
  templateText,
  type Block,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { EffortKey } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/effort-key";
import { leadTerm } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/lead-ins";
import { PositionBadge } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/position-badge";
import type { TemplateParagraph } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-text";
import {
  NO_WEIGHT_TERM,
  readingGuide,
  rirTermRange,
  WARM_UP_SET_TERM,
  type ReadingGuide,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/reading-guide";
import { RirValue } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/rir-value";
import { SetMark } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/set-mark";
import { Emphasised } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/text-parts";

import { LedProse } from "./document-prose";
import type { DocumentReading } from "./document-reading";
import { Term, TermList } from "./document-terms";

const LIST_DASH = /^—\s*/;
const TERM_SEPARATOR = /\s*[,/]\s*/;
const MARK_TERM = /^[A-D]\d?$/;
const WARM_UP_SET_LOG_TEXT = "Log it like the others.";
const HEADING_ID = "reading-guide-heading";
const TERM_MARK_CLASS = "ml-[0.45em] inline-flex align-middle";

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

function LegendTerms({ rows }: { rows: readonly TemplateParagraph[] }) {
  return (
    <TermList>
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
  blocks,
  guide,
}: {
  blocks: readonly Block[];
  guide: ReadingGuide;
}) {
  const intensities = CardioEffort.intensitiesOf(
    blocks.flatMap((block) => block.cardioSessions),
  );

  return (
    <TermList>
      {guide.noWeight.row === "own-row" && (
        <Term term={NO_WEIGHT_TERM}>
          <p>{guide.noWeight.text}</p>
        </Term>
      )}
      <Term
        term={
          <>
            {WARM_UP_SET_TERM}
            <span aria-hidden="true" className={TERM_MARK_CLASS}>
              <SetMark kind="warm-up" number={1} size="document" />
            </span>
          </>
        }
      >
        {`${guide.warmUpSet.body} ${WARM_UP_SET_LOG_TEXT}`}
      </Term>
      {intensities.length > 0 && (
        <Term term="Effort">
          <EffortKey intensities={intensities} layout="term" />
        </Term>
      )}
    </TermList>
  );
}

function hasCoolDown(blocks: readonly Block[]): boolean {
  return blocks.some((block) =>
    block.sessions.some(
      ({ coolDown }) => coolDown.enabled && coolDown.items.length > 0,
    ),
  );
}

export function DocumentReadingGuide({
  reading,
}: {
  reading: DocumentReading;
}) {
  const { language } = reading;
  const { blocks } = reading.content.plan;
  const guide = readingGuide({
    legend: templateText("legend", language),
    noWeight: templateText("noWeight", language),
  });
  const everySession = [
    templateText("warmUp", language),
    templateText("progression", language),
    ...(hasCoolDown(blocks) ? [templateText("coolDown", language)] : []),
    templateText("lowEnergy", language),
  ];

  return (
    <section
      aria-labelledby={HEADING_ID}
      className={cn(
        cardVariants({ variant: "quiet" }),
        "space-y-document-gap p-5 sheet:px-[6mm] sheet:py-[5mm]",
      )}
      data-parity-root="DocumentReadingGuide"
      data-print-keep
      data-print-page
    >
      <h2 className={DOCUMENT_SECTION_TITLE_CLASS} id={HEADING_ID}>
        How to read your sessions
      </h2>
      <div className="space-y-document-gap">
        <LegendTerms rows={guide.legend} />
        <MarkTerms blocks={blocks} guide={guide} />
      </div>
      <div className="space-y-document-gap border-t border-border-subtle pt-document-gap">
        <p className={DOCUMENT_EYEBROW_CLASS}>Every session</p>
        {everySession.map((text) => (
          <LedProse key={text} text={text} />
        ))}
      </div>
    </section>
  );
}
