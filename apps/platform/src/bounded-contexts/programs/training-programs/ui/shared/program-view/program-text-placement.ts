import {
  templateText,
  type Block,
  type TemplateKey,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { ProgramReading } from "./program-reading";
import { guideRows, readingGuide } from "./reading-guide";
import {
  parseTemplate,
  type TemplateParagraph,
  type TextPart,
} from "./text-parts";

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

/** A program holds no guide texts of its own yet, so each reads the standard wording. */
function guideText(reading: ProgramReading, key: TemplateKey): string {
  return templateText(key, reading.language);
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

function legendParts(reading: ProgramReading): TextPart[] {
  const legend = guideText(reading, "legend");
  const noWeight = guideText(reading, "noWeight");
  if (!isWritten(legend) && !isWritten(noWeight)) return [];
  const guide = readingGuide({ legend, noWeight });

  return [{ heading: guide.title || null, paragraphs: guideRows(guide) }];
}

export function programTextPlacement(
  reading: ProgramReading,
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
      ...part(guideText(reading, "steps"), "Daily steps"),
    ],
    legend: legendParts(reading),
    lowEnergy: part(guideText(reading, "lowEnergy"), null),
    warmUp: part(guideText(reading, "warmUp"), null),
    coolDown: paragraphsOf(guideText(reading, "coolDown")),
    nutrition: part(nutritionNotes, null),
    lifestyle: part(lifestyleNotes, null),
  };
}
