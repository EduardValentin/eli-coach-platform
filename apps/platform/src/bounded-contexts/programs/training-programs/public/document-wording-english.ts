import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";

export const ENGLISH_DOCUMENT_WORDING: DocumentWording = {
  language: "en",
  title: {
    standard: "Your training program",
    standardFor: (firstName) => `${firstName}'s training program`,
    version: (versionNumber) => `Version ${versionNumber}`,
  },
  cover: {
    documentLabel: (clientName) => `${clientName} program`,
    fromCoach: (coachName) => `From Coach ${coachName}`,
    draft: "draft",
    published: (date) => `published ${date}`,
    noteFrom: (coachName) => `A note from ${coachName}`,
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
