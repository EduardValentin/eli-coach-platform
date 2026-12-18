import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";
import { ENGLISH_DOCUMENT_WORDING } from "~/bounded-contexts/programs/training-programs/public/document-wording-english";

import { leadTerm } from "./lead-ins";
import { parseTemplate, type TemplateParagraph } from "./program-text";

const RIR_TERM = /^RIR\s+(\d+)(?:\s*[–-]\s*(\d+))?$/;

export const NO_WEIGHT_TERM =
  ENGLISH_DOCUMENT_WORDING.readingGuide.noWeightTerm;
export const WARM_UP_SET_TERM =
  ENGLISH_DOCUMENT_WORDING.readingGuide.warmUpSetTerm;

export function rirTermRange(
  term: string,
): { min: number; max: number } | null {
  const match = RIR_TERM.exec(term);
  if (!match) return null;
  const min = Number(match[1]);

  return { min, max: match[2] === undefined ? min : Number(match[2]) };
}

/** `on-rir`: the no-weight text closes the RIR row, since RIR is what chooses a weight the coach left out. */
type NoWeightRow = "on-rir" | "own-row" | "none";

export type ReadingGuide = {
  title: string;
  legend: TemplateParagraph[];
  noWeight: { row: NoWeightRow; text: string };
  warmUpSet: TemplateParagraph;
};

function isRirTerm(paragraph: TemplateParagraph): boolean {
  return rirTermRange(leadTerm(paragraph)) !== null;
}

function noWeightRowOf(
  paragraphs: readonly TemplateParagraph[],
  note: string,
): NoWeightRow {
  if (!note) return "none";

  return paragraphs.some(isRirTerm) ? "on-rir" : "own-row";
}

/** The rows that explain how to read a session, behind the day's "How to read this". */
export function readingGuide(
  texts: { legend: string; noWeight: string },
  wording: DocumentWording["readingGuide"] = ENGLISH_DOCUMENT_WORDING.readingGuide,
): ReadingGuide {
  const { title, paragraphs } = parseTemplate(texts.legend);
  const note = texts.noWeight.trim();
  const row = noWeightRowOf(paragraphs, note);

  return {
    title,
    legend:
      row === "on-rir"
        ? paragraphs.map((paragraph) =>
            isRirTerm(paragraph)
              ? { ...paragraph, body: `${paragraph.body} ${note}` }
              : paragraph,
          )
        : paragraphs,
    noWeight: { row, text: note },
    warmUpSet: { lead: wording.warmUpSetTerm, body: wording.warmUpSetText },
  };
}

export function guideRows(guide: ReadingGuide): TemplateParagraph[] {
  const noWeight =
    guide.noWeight.row === "own-row"
      ? [{ lead: NO_WEIGHT_TERM, body: guide.noWeight.text }]
      : [];

  return [...guide.legend, ...noWeight, guide.warmUpSet];
}
