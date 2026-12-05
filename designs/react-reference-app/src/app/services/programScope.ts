export const PROGRAM_SCOPES = ['full', 'version-one'] as const;
export type ProgramScope = (typeof PROGRAM_SCOPES)[number];

/**
 * The full prototype runs ahead of production; `version-one` shows the builder, the program page and the Program card as production ships them
 * with publishing version 1: no warnings, preview, week card, texts, documents, new versions or choosable weeks.
 */
export function showsLaterStories(scope: ProgramScope): boolean {
  return scope === 'full';
}
