import { useId, type ReactNode } from "react";

import {
  DOCUMENT_CARD_TITLE_CLASS,
  DOCUMENT_HEAD_CLASS,
  DOCUMENT_PROSE_CLASS,
  DOCUMENT_SECTION_TITLE_CLASS,
} from "~/shared/design-system/lib";
import { COACH_DISPLAY_NAME } from "~/shared/brand";

import { useDocumentWording } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/document-wording";
import {
  ledBy,
  withLeadIn,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/lead-ins";
import {
  parseTemplate,
  type TemplateParagraph,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-text";
import {
  isOptionalText,
  isWritten,
  textOf,
  type ProgramTextTarget,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { TemplateBody } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/text-parts";

import {
  DocumentHeading,
  OptionalMark,
  useDocumentEditing,
} from "./document-editing";
import type { DocumentReading } from "./document-reading";
import { TermProse } from "./document-terms";
import { DocumentTextSlot } from "./document-text-slot";

export function Prose({
  paragraphs,
}: {
  paragraphs: readonly TemplateParagraph[];
}) {
  return (
    <TemplateBody className={DOCUMENT_PROSE_CLASS} paragraphs={paragraphs} />
  );
}

const TITLE_CLASS_BY_LEVEL = {
  2: DOCUMENT_SECTION_TITLE_CLASS,
  3: DOCUMENT_CARD_TITLE_CLASS,
} as const;

/** A coach text's title heads it at `level`; without one it stands as labelled rows. */
export function TitledProse({
  text,
  level,
}: {
  text: string;
  level: keyof typeof TITLE_CLASS_BY_LEVEL;
}) {
  const { title, paragraphs } = parseTemplate(text);
  if (!title) return <TermProse paragraphs={withLeadIn(paragraphs)} />;

  return (
    <>
      <DocumentHeading className={TITLE_CLASS_BY_LEVEL[level]} level={level}>
        {title}
      </DocumentHeading>
      <TermProse paragraphs={paragraphs} />
    </>
  );
}

/** A coach text with no heading of its own still stands as a labelled row, so its title or opening clause becomes the label. */
export function LedProse({ text, lang }: { text: string; lang?: "en" }) {
  const { title, paragraphs } = parseTemplate(text);

  return (
    <TermProse
      lang={lang}
      paragraphs={title ? ledBy(title, paragraphs) : withLeadIn(paragraphs)}
    />
  );
}

/** The coach's note to open a document or a block; on a cover it carries the version's change note under it. */
export function NoteFromCoach({
  reading,
  target,
  children,
}: {
  reading: DocumentReading;
  target: ProgramTextTarget;
  children?: ReactNode;
}) {
  const captionId = useId();
  const editing = useDocumentEditing();
  const { cover } = useDocumentWording();
  const marksOptional =
    editing !== null &&
    isOptionalText(target) &&
    !isWritten(textOf(reading, target));

  return (
    <figure className="max-w-measure space-y-document-tight border-l-2 border-brand-primary pl-4 print:break-inside-avoid">
      <figcaption
        className={DOCUMENT_HEAD_CLASS}
        id={editing ? captionId : undefined}
        tabIndex={editing ? -1 : undefined}
      >
        {cover.noteFrom(COACH_DISPLAY_NAME)}
        {marksOptional && <OptionalMark />}
      </figcaption>
      <DocumentTextSlot
        labelledBy={captionId}
        reading={reading}
        target={target}
      >
        {(text) => <Prose paragraphs={parseTemplate(text).paragraphs} />}
      </DocumentTextSlot>
      {children}
    </figure>
  );
}
