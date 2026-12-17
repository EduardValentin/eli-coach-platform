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

const DOCUMENT_TYPOGRAPHY: DocumentTypography = {
  body: DOCUMENT_PROSE_CLASS,
  heading: DOCUMENT_SECTION_TITLE_CLASS,
};

export type TextSlotLabel = {
  text: string;
  level?: HeadingLevel;
  className?: string;
};

export type TextSlotProps = {
  target: ProgramTextTarget;
  label?: TextSlotLabel;
  labelledBy?: string;
  className?: string;
  typography?: Partial<DocumentTypography>;
  leadSeparator?: string;
  children: (text: string) => ReactNode;
};

/** What the document asks of an editor: a slot that stands where a text prints. */
export type DocumentEditing = { Slot: ComponentType<TextSlotProps> };

type DocumentEditingValue = {
  editing: DocumentEditing | null;
  topLevel: HeadingLevel;
  typography: DocumentTypography;
};

const DocumentEditingContext = createContext<DocumentEditingValue>({
  editing: null,
  topLevel: 1,
  typography: DOCUMENT_TYPOGRAPHY,
});

export function DocumentEditingProvider({
  editing,
  topLevel = 1,
  typography = DOCUMENT_TYPOGRAPHY,
  children,
}: {
  editing: DocumentEditing | null;
  topLevel?: HeadingLevel;
  typography?: DocumentTypography;
  children: ReactNode;
}) {
  return (
    <DocumentEditingContext.Provider value={{ editing, topLevel, typography }}>
      {children}
    </DocumentEditingContext.Provider>
  );
}

export function useDocumentEditing(): DocumentEditing | null {
  return useContext(DocumentEditingContext).editing;
}

export function useDocumentTypography(): DocumentTypography {
  return useContext(DocumentEditingContext).typography;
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
