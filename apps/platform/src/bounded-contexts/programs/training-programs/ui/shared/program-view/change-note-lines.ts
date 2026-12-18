import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";

export const WHAT_CHANGED_LEAD = ENGLISH_DOCUMENT_WORDING.cover.whatChangedLead;

/** A change note as its written lines: split at line breaks, trimmed, blank lines dropped. */
export function changeNoteLines(changeNote: string): string[] {
  return changeNote
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");
}
