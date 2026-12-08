import { describe, expect, it } from 'vitest';
import { PROGRAM_SCOPES, showsLaterStories, showsWeekReading } from './programScope';

describe('programScope', () => {
  it('lists the scopes the Dev Toggle offers', () => {
    expect(PROGRAM_SCOPES).toEqual(['full', 'week-reading', 'version-one']);
  });

  it('shows the week reading at every scope but publishing version 1', () => {
    expect(PROGRAM_SCOPES.filter(showsWeekReading)).toEqual(['full', 'week-reading']);
  });

  it('shows what later stories bring only at the full scope', () => {
    expect(PROGRAM_SCOPES.filter(showsLaterStories)).toEqual(['full']);
  });
});
