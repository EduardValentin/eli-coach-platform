import { leadTerm } from "./lead-ins";
import { parseTemplate, type TemplateParagraph } from "./text-parts";

const RIR_TERM = /^RIR\s+(\d+)(?:\s*[–-]\s*(\d+))?$/;

const NO_WEIGHT_TERM = "No weight listed";
const WARM_UP_SET_TERM = "Warm-up set";
const WARM_UP_SET_TEXT = "Lighter, to build up to your working weight.";

/** `on-rir`: the no-weight text closes the RIR row, since RIR is what chooses a weight the coach left out. */
type NoWeightRow = "on-rir" | "own-row" | "none";

type ReadingGuide = {
  title: string;
  legend: TemplateParagraph[];
  noWeight: { row: NoWeightRow; text: string };
  warmUpSet: TemplateParagraph;
};

function isRirTerm(paragraph: TemplateParagraph): boolean {
  return RIR_TERM.test(leadTerm(paragraph));
}

function noWeightRowOf(
  paragraphs: readonly TemplateParagraph[],
  note: string,
): NoWeightRow {
  if (!note) return "none";

  return paragraphs.some(isRirTerm) ? "on-rir" : "own-row";
}

/** The rows that explain how to read a session, behind the day's "How to read this". */
export function readingGuide(texts: {
  legend: string;
  noWeight: string;
}): ReadingGuide {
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
    warmUpSet: { lead: WARM_UP_SET_TERM, body: WARM_UP_SET_TEXT },
  };
}

export function guideRows(guide: ReadingGuide): TemplateParagraph[] {
  const noWeight =
    guide.noWeight.row === "own-row"
      ? [{ lead: NO_WEIGHT_TERM, body: guide.noWeight.text }]
      : [];

  return [...guide.legend, ...noWeight, guide.warmUpSet];
}
