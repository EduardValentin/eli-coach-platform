import {
  DOCUMENT_CARD_TITLE_CLASS,
  DOCUMENT_HEAD_CLASS,
  DOCUMENT_PROSE_CLASS,
  DOCUMENT_SECTION_TITLE_CLASS,
} from "~/shared/design-system/lib";
import { COACH_DISPLAY_NAME } from "~/shared/brand";

import {
  ledBy,
  withLeadIn,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/lead-ins";
import {
  parseTemplate,
  type TemplateParagraph,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-text";
import { isWritten } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { TemplateBody } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/text-parts";

import { TermProse } from "./document-terms";

function Prose({ paragraphs }: { paragraphs: readonly TemplateParagraph[] }) {
  return (
    <TemplateBody className={DOCUMENT_PROSE_CLASS} paragraphs={paragraphs} />
  );
}

const TITLE_BY_LEVEL = {
  2: { Tag: "h2", className: DOCUMENT_SECTION_TITLE_CLASS },
  3: { Tag: "h3", className: DOCUMENT_CARD_TITLE_CLASS },
} as const;

/** A coach text's title heads it at `level`; without one it stands as labelled rows. */
export function TitledProse({
  text,
  level,
}: {
  text: string;
  level: keyof typeof TITLE_BY_LEVEL;
}) {
  const { title, paragraphs } = parseTemplate(text);
  if (!title) return <TermProse paragraphs={withLeadIn(paragraphs)} />;
  const { Tag, className } = TITLE_BY_LEVEL[level];

  return (
    <>
      <Tag className={className}>{title}</Tag>
      <TermProse paragraphs={paragraphs} />
    </>
  );
}

/** A coach text with no heading of its own still stands as a labelled row, so its title or opening clause becomes the label. */
export function LedProse({ text }: { text: string }) {
  const { title, paragraphs } = parseTemplate(text);

  return (
    <TermProse
      paragraphs={title ? ledBy(title, paragraphs) : withLeadIn(paragraphs)}
    />
  );
}

const CHANGE_NOTE_LEAD = "What changed:";

/** The coach's note to open a document or a block; on a cover it carries the version's change note under it. */
export function NoteFromCoach({
  text,
  changeNote = "",
}: {
  text: string;
  changeNote?: string;
}) {
  if (!isWritten(text) && !isWritten(changeNote)) return null;

  return (
    <figure className="max-w-measure space-y-document-tight border-l-2 border-brand-primary pl-4 print:break-inside-avoid">
      <figcaption className={DOCUMENT_HEAD_CLASS}>
        {`A note from ${COACH_DISPLAY_NAME}`}
      </figcaption>
      {isWritten(text) && <Prose paragraphs={parseTemplate(text).paragraphs} />}
      {isWritten(changeNote) && (
        <Prose
          paragraphs={ledBy(
            CHANGE_NOTE_LEAD,
            parseTemplate(changeNote).paragraphs,
          )}
        />
      )}
    </figure>
  );
}
