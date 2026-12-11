export const PROGRAM_SCOPES = ['full', 'week-reading', 'version-one'] as const;
export type ProgramScope = (typeof PROGRAM_SCOPES)[number];

/**
 * The full prototype runs ahead of production. `week-reading` shows the program page and the Program card as the story that reads the published
 * program week by week ships them: the week card, its days, the texts and the choosable timeline, without documents, new versions or the preview, and also shows her Program page as GEN-255 ships it: no PDF, no versions list and no what-changed notice. The draft review count, its list and the publish dialog's warnings show at every scope.
 * `version-one` shows them as publishing version 1 ships them: no preview, week card, texts, documents, new versions or choosable weeks.
 */
export function showsWeekReading(scope: ProgramScope): boolean {
  return scope !== 'version-one';
}

export function showsLaterStories(scope: ProgramScope): boolean {
  return scope === 'full';
}
