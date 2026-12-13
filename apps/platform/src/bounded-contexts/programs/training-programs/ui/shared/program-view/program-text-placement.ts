import {
  templateText,
  type Block,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { ProgramReading } from "./program-reading";
import {
  parseTemplate,
  type TemplateParagraph,
  type TextPart,
} from "./program-text";

export type PlacedTexts = {
  plan: { focus: TemplateParagraph[]; note: TemplateParagraph[] };
  blockAndSplit: TextPart[];
  legend: TextPart[];
  lowEnergy: TextPart[];
  warmUp: TextPart[];
  coolDown: TemplateParagraph[];
  nutrition: TextPart[];
  lifestyle: TextPart[];
};

function isWritten(text: string): boolean {
  return text.trim() !== "";
}

const LEAD_IN_END = /[:,]$/;

/** A bold lead-in's text as a term: "RIR 2:" reads "RIR 2". */
function leadTerm(paragraph: TemplateParagraph): string {
  return paragraph.lead?.replace(LEAD_IN_END, "") ?? "";
}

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
function readingGuide(texts: {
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

function guideRows(guide: ReadingGuide): TemplateParagraph[] {
  const noWeight =
    guide.noWeight.row === "own-row"
      ? [{ lead: NO_WEIGHT_TERM, body: guide.noWeight.text }]
      : [];

  return [...guide.legend, ...noWeight, guide.warmUpSet];
}

function part(text: string, fallbackHeading: string | null): TextPart[] {
  if (!isWritten(text)) return [];
  const { title, paragraphs } = parseTemplate(text);
  const opensWithLead = paragraphs[0]?.lead !== undefined;

  return [
    {
      heading: title || (opensWithLead ? null : fallbackHeading),
      paragraphs,
    },
  ];
}

function paragraphsOf(text: string): TemplateParagraph[] {
  return isWritten(text) ? parseTemplate(text).paragraphs : [];
}

function legendParts(reading: Pick<ProgramReading, "language">): TextPart[] {
  // A program holds no guide texts of its own yet, so each reads the standard wording.
  const legend = templateText("legend", reading.language);
  const noWeight = templateText("noWeight", reading.language);
  if (!isWritten(legend) && !isWritten(noWeight)) return [];
  const guide = readingGuide({ legend, noWeight });

  return [{ heading: guide.title || null, paragraphs: guideRows(guide) }];
}

export function programTextPlacement(
  reading: Pick<ProgramReading, "language" | "exercisesById" | "content">,
  block: Block,
): PlacedTexts {
  const { header, nutritionNotes, lifestyleNotes } = reading.content;

  return {
    plan: {
      focus: paragraphsOf(header.focus),
      note: paragraphsOf(header.personalNote),
    },
    blockAndSplit: [
      ...part(block.introText, "About this block"),
      ...part(block.clientNote, "A note from your coach"),
      ...part(block.split.text, "Your split"),
      ...part(block.missedDayNote, "If you miss a session"),
      ...part(templateText("steps", reading.language), "Daily steps"),
    ],
    legend: legendParts(reading),
    lowEnergy: part(templateText("lowEnergy", reading.language), null),
    warmUp: part(templateText("warmUp", reading.language), null),
    coolDown: paragraphsOf(templateText("coolDown", reading.language)),
    nutrition: part(nutritionNotes, null),
    lifestyle: part(lifestyleNotes, null),
  };
}
