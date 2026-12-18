import type { Block } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";

export function weeksText(
  weeks: number,
  sheet: DocumentWording = ENGLISH_DOCUMENT_WORDING,
): string {
  return sheet.counted.weeks(weeks);
}

export type WeekSpan = { startWeek: number; endWeek: number };

export function blockSpan(
  blocks: readonly Pick<Block, "weeks">[],
  index: number,
): WeekSpan {
  const startWeek =
    blocks.slice(0, index).reduce((total, block) => total + block.weeks, 0) + 1;

  return { startWeek, endWeek: startWeek + blocks[index].weeks - 1 };
}
