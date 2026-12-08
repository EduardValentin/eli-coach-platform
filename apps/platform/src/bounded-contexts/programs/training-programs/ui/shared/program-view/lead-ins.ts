import type { TemplateParagraph } from "./text-parts";

const LEAD_IN_END = /[:,]$/;

/** A bold lead-in's text as a term: "RIR 2:" reads "RIR 2". */
export function leadTerm(paragraph: TemplateParagraph): string {
  return paragraph.lead?.replace(LEAD_IN_END, "") ?? "";
}
