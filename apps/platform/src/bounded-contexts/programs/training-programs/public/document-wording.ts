import type { ProgramLanguage } from "~/bounded-contexts/programs/training-programs/domain/program";

import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";

/** Every word the document supplies itself, in one language; the coach's texts are not in it. */
export type DocumentWording = {
  language: ProgramLanguage;
  title: {
    standard: string;
    standardFor: (firstName: string) => string;
    version: (versionNumber: number) => string;
  };
  cover: {
    documentLabel: (clientName: string) => string;
    fromCoach: (coachName: string) => string;
    draft: string;
    published: (date: string) => string;
    noteFrom: (coachName: string) => string;
    whatChangedLead: string;
  };
  glance: {
    heading: string;
    backLink: string;
  };
  readingGuide: {
    heading: string;
    everySession: string;
    effortTerm: string;
    noWeightTerm: string;
    warmUpSetTerm: string;
    warmUpSetText: string;
    warmUpSetLogText: string;
    progressionTitle: string;
  };
  closing: { nutrition: string; lifestyle: string };
};

const SHEETS: Record<ProgramLanguage, DocumentWording> = {
  en: ENGLISH_DOCUMENT_WORDING,
  ro: ENGLISH_DOCUMENT_WORDING,
};

export function documentWordingOf(language: ProgramLanguage): DocumentWording {
  return SHEETS[language];
}
