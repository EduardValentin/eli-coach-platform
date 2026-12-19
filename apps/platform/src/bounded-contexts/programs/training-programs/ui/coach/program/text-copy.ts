import { COACH_DISPLAY_NAME } from "~/shared/brand";

import { documentTitleOf } from "~/bounded-contexts/programs/training-programs/public/program-document";
import type {
  ProgramLanguage,
  ProgramTextTarget,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

type TextKey = ProgramTextTarget["key"];

const NAMES: Record<TextKey, string> = {
  title: "Program title",
  focus: "Focus until the next check-in",
  personalNote: `Note from ${COACH_DISPLAY_NAME}`,
  changeNote: "What changed and why",
  nutrition: "Nutrition",
  lifestyle: "Lifestyle",
  intro: "Block intro",
  note: "Note for this block",
  split: "Split text",
  missedDay: "Missed-day note",
  legend: "How to read your session",
  noWeight: "No weight listed",
  warmUp: "Warm-up",
  progression: "How to progress",
  coolDown: "Cool-down",
  lowEnergy: "Low-energy session",
  calibration: "Calibration week",
  steps: "Daily steps",
};

const HINTS: Record<Exclude<TextKey, "title">, string> = {
  focus: "What she concentrates on until her next check-in form",
  personalNote: "A few words from you to open her program",
  changeNote: "What you changed in this version, and why",
  nutrition: "e.g. protein at every meal, two litres of water a day",
  lifestyle: "e.g. lights out by 23:00, a 10-minute walk after lunch",
  intro: "What this block is for and how it should feel",
  note: "Anything personal she should know about this block",
  split: "How her training week is split",
  missedDay: "What she does when she misses a session",
  legend: "One line per term: the term in bold, then what it means",
  noWeight: "How she picks a weight when none is listed",
  warmUp: "How she warms up before every session",
  progression: "When she adds weight or reps",
  coolDown: "How she cools down after a session",
  lowEnergy: "What she does on a low-energy day",
  calibration: "How the first week of a block works",
  steps: "Why her daily steps matter",
};

export function textName(target: ProgramTextTarget): string {
  return NAMES[target.key];
}

/** An unwritten title hints at what the cover prints in its place, the client's name, in the program's language. */
export function textHint(
  target: ProgramTextTarget,
  client: { firstName: string },
  language: ProgramLanguage,
): string {
  return target.key === "title"
    ? documentTitleOf("", client.firstName, language)
    : HINTS[target.key];
}
