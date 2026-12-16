import {
  templateText,
  type Block,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import type { ProgramReading } from "./program-reading";
import { guideRows, readingGuide } from "./reading-guide";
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

export function isWritten(text: string): boolean {
  return text.trim() !== "";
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
