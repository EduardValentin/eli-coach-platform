import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";

/** A sheet's entry by its path, "dates.months.11": a fixed string, or a function for an entry that takes values. */
type WordingLeaf = [path: string, value: unknown];

function leavesUnder(path: string, value: unknown): WordingLeaf[] {
  if (typeof value !== "object" || value === null) return [[path, value]];

  return Object.entries(value).flatMap(([key, inner]) =>
    leavesUnder(path === "" ? key : `${path}.${key}`, inner),
  );
}

/** Every entry of a sheet in the sheet's order, its language left out. */
export function wordingLeavesOf(sheet: DocumentWording): WordingLeaf[] {
  return leavesUnder("", sheet).filter(([path]) => path !== "language");
}

export function stringLeavesOf(sheet: DocumentWording): Map<string, string> {
  return new Map(
    wordingLeavesOf(sheet).flatMap(([path, value]): [string, string][] =>
      typeof value === "string" ? [[path, value]] : [],
    ),
  );
}
