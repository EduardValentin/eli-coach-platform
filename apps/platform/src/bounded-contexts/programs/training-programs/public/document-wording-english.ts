/** Checked against `DocumentWording` where `document-wording.ts` lists the sheets; importing the type here would close an import cycle. */
export const ENGLISH_DOCUMENT_WORDING = {
  language: "en" as const,
  title: {
    standard: "Your training program",
    standardFor: (firstName: string) => `${firstName}'s training program`,
    version: (versionNumber: number) => `Version ${versionNumber}`,
  },
  cover: {
    documentLabel: (clientName: string) => `${clientName} program`,
    fromCoach: (coachName: string) => `From Coach ${coachName}`,
    draft: "draft",
    published: (date: string) => `published ${date}`,
    noteFrom: (coachName: string) => `A note from ${coachName}`,
    whatChangedLead: "What changed:",
  },
  glance: {
    heading: "Your program at a glance",
    backLink: "Back to your program at a glance",
  },
  readingGuide: {
    heading: "How to read your sessions",
    everySession: "Every session",
    effortTerm: "Effort",
    noWeightTerm: "No weight listed",
    warmUpSetTerm: "Warm-up set",
    warmUpSetText: "Lighter, to build up to your working weight.",
    warmUpSetLogText: "Log it like the others.",
    progressionTitle: "How to progress",
  },
  closing: { nutrition: "Nutrition", lifestyle: "Lifestyle" },
};
