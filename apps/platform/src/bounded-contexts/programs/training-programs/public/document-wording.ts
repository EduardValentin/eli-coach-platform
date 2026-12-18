import type { ProgramLanguage } from "~/bounded-contexts/programs/training-programs/domain/program";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";

import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";

const SHEETS: Record<ProgramLanguage, DocumentWording> = {
  en: ENGLISH_DOCUMENT_WORDING,
  ro: ENGLISH_DOCUMENT_WORDING,
};

export function documentWordingOf(language: ProgramLanguage): DocumentWording {
  return SHEETS[language];
}
