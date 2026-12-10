/** One paragraph of a program text; a bold opening phrase is its `lead`. */
export type TemplateParagraph = { lead?: string; body: string };

/** A text as it is placed in the program, under its heading when it has one. */
export type TextPart = {
  heading: string | null;
  paragraphs: TemplateParagraph[];
};

const HEADING_LINE = /^\*\*([^*]+)\*\*$/;
const LEAD_LINE = /^\*\*([^*]+)\*\*\s+(.+)$/;

function paragraphOf(line: string): TemplateParagraph {
  const lead = LEAD_LINE.exec(line);

  return lead ? { lead: lead[1], body: lead[2] } : { body: line };
}

/** A bold first line is the text's title; every other line is a paragraph. */
export function parseTemplate(text: string): {
  title: string;
  paragraphs: TemplateParagraph[];
} {
  const lines = text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => line.trim());
  const heading = HEADING_LINE.exec(lines[0] ?? "");
  const body = heading ? lines.slice(1) : lines;

  return { title: heading?.[1] ?? "", paragraphs: body.map(paragraphOf) };
}

/** Removes bold markers only; single-asterisk emphasis stays. */
export function plainText(text: string): string {
  return text.replaceAll("**", "");
}
