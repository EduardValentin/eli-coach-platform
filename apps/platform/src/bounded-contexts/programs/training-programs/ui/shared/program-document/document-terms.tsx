import type { ReactNode } from "react";

import {
  cn,
  DOCUMENT_PROSE_CLASS,
  DOCUMENT_TERM_CLASS,
} from "~/shared/design-system/lib";

import {
  termRowOf,
  type TermRow,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/lead-ins";
import type { TemplateParagraph } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-text";
import { TemplateBody } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/text-parts";

/** The coach edits these texts as paragraphs, so a bold lead-in takes the term column while she types, as it will in print. */
export const EDITED_TERM_ROWS_CLASS = cn(
  DOCUMENT_PROSE_CLASS,
  "phone:[&>p>strong:first-child]:block sheet:[&>p:has(>strong:first-child)]:grid sheet:[&>p>:not(:first-child)]:col-start-2",
  "sheet:[&>p]:grid-cols-[var(--document-term-column)_minmax(0,1fr)] sheet:[&>p]:gap-x-(--document-term-gap)",
);

export function TermList({
  lang,
  children,
}: {
  lang?: "en";
  children: ReactNode;
}) {
  return (
    <dl
      lang={lang}
      className="grid items-baseline text-document-body leading-document-prose sheet:grid-cols-[var(--document-term-column)_minmax(0,1fr)] sheet:gap-x-(--document-term-gap) sheet:gap-y-document-gap"
    >
      {children}
    </dl>
  );
}

export function Term({
  term,
  children,
}: {
  term: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <dt
        className={cn(
          DOCUMENT_TERM_CLASS,
          "leading-document-prose phone:mt-document-gap phone:first:mt-0",
        )}
      >
        {term}
      </dt>
      <dd className="max-w-prose-measure text-text-primary">{children}</dd>
    </>
  );
}

function termRowsOf(paragraphs: readonly TemplateParagraph[]): {
  opening: TemplateParagraph[];
  rows: TermRow[];
} {
  const opening: TemplateParagraph[] = [];
  const rows: TermRow[] = [];
  for (const paragraph of paragraphs) {
    if (paragraph.lead !== undefined) {
      rows.push(termRowOf(paragraph.lead, paragraph.body));
    } else {
      (rows.at(-1)?.paragraphs ?? opening).push(paragraph);
    }
  }

  return { opening, rows };
}

/** Paragraphs before the first lead-in have no term to stand beside, so they stay prose above the rows. */
export function TermProse({
  paragraphs,
  lang,
}: {
  paragraphs: readonly TemplateParagraph[];
  lang?: "en";
}) {
  const { opening, rows } = termRowsOf(paragraphs);

  return (
    <div className="space-y-document-gap" lang={lang}>
      {opening.length > 0 && (
        <TemplateBody className={DOCUMENT_PROSE_CLASS} paragraphs={opening} />
      )}
      {rows.length > 0 && (
        <TermList>
          {rows.map((row) => (
            <Term key={row.term} term={row.term}>
              <TemplateBody
                className={DOCUMENT_PROSE_CLASS}
                paragraphs={row.paragraphs}
              />
            </Term>
          ))}
        </TermList>
      )}
    </div>
  );
}
