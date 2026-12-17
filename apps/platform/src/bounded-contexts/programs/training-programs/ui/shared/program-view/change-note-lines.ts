/** A change note as its written lines: split at line breaks, trimmed, blank lines dropped. */
export function changeNoteLines(changeNote: string): string[] {
  return changeNote
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");
}
