import {
  createContext,
  useContext,
  type ComponentType,
  type ReactNode,
} from "react";

import {
  DOCUMENT_PROSE_CLASS,
  DOCUMENT_SECTION_TITLE_CLASS,
} from "~/shared/design-system/lib";

import type { ProgramTextTarget } from "~/bounded-contexts/programs/training-programs/public/program-editing";

export type HeadingLevel = 1 | 2 | 3 | 4;

/** The type an open text takes: its body and its title line, as the document prints them. */
export type DocumentTypography = { body: string; heading: string };

export const DOCUMENT_TYPOGRAPHY: DocumentTypography = {
  body: DOCUMENT_PROSE_CLASS,
  heading: DOCUMENT_SECTION_TITLE_CLASS,
};

/** `lang` marks a label that names a field for the coach and never prints, so it stays English inside any document. */
export type TextSlotLabel = {
  text: string;
  level?: HeadingLevel;
  className?: string;
  lang?: "en";
};

export type TextSlotProps = {
  target: ProgramTextTarget;
  label?: TextSlotLabel;
  labelledBy?: string;
  className?: string;
  typography?: Partial<DocumentTypography>;
  leadSeparator?: string;
  /** `lang` is set while a non-English document prints a text still on its English standard. */
  children: (text: string, lang?: "en") => ReactNode;
};

/** What the document asks of an editor: a slot that stands where a text prints. */
export type DocumentEditing = { Slot: ComponentType<TextSlotProps> };

type DocumentEditingValue = {
  editing: DocumentEditing | null;
  topLevel: HeadingLevel;
};

const DocumentEditingContext = createContext<DocumentEditingValue>({
  editing: null,
  topLevel: 1,
});

export function DocumentEditingProvider({
  editing,
  topLevel = 1,
  children,
}: {
  editing: DocumentEditing | null;
  topLevel?: HeadingLevel;
  children: ReactNode;
}) {
  return (
    <DocumentEditingContext.Provider value={{ editing, topLevel }}>
      {children}
    </DocumentEditingContext.Provider>
  );
}

export function useDocumentEditing(): DocumentEditing | null {
  return useContext(DocumentEditingContext).editing;
}

const HEADING_TAGS = ["h1", "h2", "h3", "h4", "h5", "h6"] as const;
const DEEPEST_HEADING = HEADING_TAGS.length - 1;

/** A heading at the document's own `level`, moved down so the document's top sits at `topLevel`. */
export function DocumentHeading({
  level,
  id,
  tabIndex,
  className,
  children,
}: {
  level: HeadingLevel;
  id?: string;
  tabIndex?: number;
  className?: string;
  children: ReactNode;
}) {
  const { topLevel } = useContext(DocumentEditingContext);
  const Tag = HEADING_TAGS[Math.min(level + topLevel - 2, DEEPEST_HEADING)];

  return (
    <Tag className={className} id={id} tabIndex={tabIndex}>
      {children}
    </Tag>
  );
}

/** Follows the name of an unwritten text she may leave out. */
export function OptionalMark() {
  return (
    <>
      {" "}
      <span className="font-normal" lang="en">
        (optional)
      </span>
    </>
  );
}
