import type {
  ProgramLanguage,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/domain/program";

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
  dates: {
    weekdays: Record<Weekday, string>;
    weekdayAbbreviations: Record<Weekday, string>;
    months: readonly string[];
    shortMonths: readonly string[];
    spokenRange: (first: string, last: string) => string;
  };
  numbers: {
    whole: (value: number) => string;
    decimal: (value: number) => string;
  };
};
