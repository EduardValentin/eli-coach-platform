import { describe, expect, it } from 'vitest';
import { WEEKDAYS, type Block, type CalendarEntry } from '../domain/program';
import { BUILDER_SESSIONS, hasCardioSessions, hasWeeklySets, listedSessions } from './builderSessions';

const REST: CalendarEntry = { kind: 'rest' };

function blockWithOneSessionAndOneCardioDay(): Block {
  const calendar = Object.fromEntries(WEEKDAYS.map(day => [day, REST])) as Block['calendar'];
  calendar.mon = { kind: 'session', sessionId: 's1' };
  calendar.sat = { kind: 'cardio', cardioId: 'c1' };
  return {
    calendar,
    sessions: [{ id: 's1' }],
    cardioSessions: [{ id: 'c1', segments: [] }],
  } as unknown as Block;
}

describe('builder sessions setting', () => {
  it('offers the full prototype, the first week with cardio, and the first week as production ships it', () => {
    expect(BUILDER_SESSIONS).toEqual(['full', 'first-week-cardio', 'first-week']);
  });

  it('shows weekly sets only in the full prototype', () => {
    expect(BUILDER_SESSIONS.filter(hasWeeklySets)).toEqual(['full']);
  });

  it('shows cardio sessions in every setting but the first week without cardio', () => {
    expect(BUILDER_SESSIONS.filter(hasCardioSessions)).toEqual(['full', 'first-week-cardio']);
  });

  it('lists a cardio day only where cardio sessions are shown', () => {
    const block = blockWithOneSessionAndOneCardioDay();

    expect(listedSessions(block, 'full').map(entry => entry.kind)).toEqual(['strength', 'cardio']);
    expect(listedSessions(block, 'first-week-cardio').map(entry => entry.kind)).toEqual(['strength', 'cardio']);
    expect(listedSessions(block, 'first-week').map(entry => entry.kind)).toEqual(['strength']);
  });
});
