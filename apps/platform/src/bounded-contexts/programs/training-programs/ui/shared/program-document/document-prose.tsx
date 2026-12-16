import {
  DOCUMENT_HEAD_CLASS,
  DOCUMENT_PROSE_CLASS,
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
import { isWritten } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-text-placement";
import { TemplateBody } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/text-parts";

import { TermProse } from "./document-terms";

function Prose({ paragraphs }: { paragraphs: readonly TemplateParagraph[] }) {
  return (
    <TemplateBody className={DOCUMENT_PROSE_CLASS} paragraphs={paragraphs} />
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

export function NoteFromCoach({ text }: { text: string }) {
  if (!isWritten(text)) return null;

  return (
    <figure
      className="max-w-measure space-y-document-tight border-l-2 border-brand-primary pl-4"
      data-print-keep
    >
      <figcaption className={DOCUMENT_HEAD_CLASS}>
        {`A note from ${COACH_DISPLAY_NAME}`}
      </figcaption>
      <Prose paragraphs={parseTemplate(text).paragraphs} />
    </figure>
  );
}
