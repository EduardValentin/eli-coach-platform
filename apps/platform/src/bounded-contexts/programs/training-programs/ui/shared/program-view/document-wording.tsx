import { createContext, useContext, type ReactNode } from "react";

import type { ProgramLanguage } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { documentWordingOf } from "~/bounded-contexts/programs/training-programs/public/document-wording";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";
import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";

/** Outside a document, a shared piece reads English, so the builder and the client's Program page never change language. */
const DocumentWordingContext = createContext<DocumentWording>(
  ENGLISH_DOCUMENT_WORDING,
);

export function DocumentWordingProvider({
  language,
  children,
}: {
  language: ProgramLanguage;
  children: ReactNode;
}) {
  return (
    <DocumentWordingContext.Provider value={documentWordingOf(language)}>
      {children}
    </DocumentWordingContext.Provider>
  );
}

export function useDocumentWording(): DocumentWording {
  return useContext(DocumentWordingContext);
}
