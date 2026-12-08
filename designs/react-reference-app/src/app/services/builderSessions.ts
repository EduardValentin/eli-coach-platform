import type { Block } from '../domain/program';
import { plannedSessions, type PlannedSession } from '../domain/weekEditing';

export const BUILDER_SESSIONS = ['full', 'first-week-cardio', 'first-week'] as const;
export type BuilderSessions = (typeof BUILDER_SESSIONS)[number];

/**
 * What the builder shows beyond the first week of a session:
 * - `full`: the weekly sets and the cardio sessions, the prototype ahead of production.
 * - `first-week-cardio`: the first week's sets and the cardio sessions, the builder as the cardio days story ships it.
 * - `first-week`: the first week's sets and no cardio sessions, the builder as production shipped it before that story.
 */
export function hasWeeklySets(sessions: BuilderSessions): boolean {
  return sessions === 'full';
}

export function hasCardioSessions(sessions: BuilderSessions): boolean {
  return sessions !== 'first-week';
}

/** The sessions listed under the week: without cardio sessions, a cardio day has no session to list. */
export function listedSessions(block: Block, sessions: BuilderSessions): PlannedSession[] {
  return plannedSessions(block).filter(entry => entry.kind !== 'cardio' || hasCardioSessions(sessions));
}
