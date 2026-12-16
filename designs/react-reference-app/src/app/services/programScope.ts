export const PROGRAM_SCOPES = ['full', 'documents', 'new-version', 'week-reading', 'version-one'] as const;
export type ProgramScope = (typeof PROGRAM_SCOPES)[number];

/**
 * The full prototype runs ahead of production. `documents` shows the pages as the document story ships them, with documents, their links and her exercise page, without the change note, her what-changed notice, what changed on the cover, the Texts tab or the preview.
 * `new-version` shows the pages as the story that starts a later version ships them: new versions, the versions lists and the 14-day warning, without documents, the change note or the preview.
 * `week-reading` shows the program page and the Program card as the story that reads the published program week by week ships them: the week card, its days, the texts and the choosable timeline, without documents, new versions or the preview, and also shows her Program page as GEN-255 ships it: no PDF, no versions list and no what-changed notice. The draft review count, its list and the publish dialog's warnings show at every scope.
 * `version-one` shows them as publishing version 1 ships them: no preview, week card, texts, documents, new versions or choosable weeks.
 */
export function showsWeekReading(scope: ProgramScope): boolean {
  return scope !== 'version-one';
}

export function showsNewVersions(scope: ProgramScope): boolean {
  return scope === 'full' || scope === 'documents' || scope === 'new-version';
}

export function showsDocuments(scope: ProgramScope): boolean {
  return scope === 'full' || scope === 'documents';
}

export function showsVersionTexts(scope: ProgramScope): boolean {
  return scope === 'full';
}
