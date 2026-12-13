import { describe, expect, it } from 'vitest';
import { PROGRAM_SCOPES, showsDocuments, showsNewVersions, showsWeekReading } from './programScope';

describe('programScope', () => {
  it('lists the scopes the Dev Toggle offers', () => {
    expect(PROGRAM_SCOPES).toEqual(['full', 'new-version', 'week-reading', 'version-one']);
  });

  it('shows the week reading at every scope but publishing version 1', () => {
    expect(PROGRAM_SCOPES.filter(showsWeekReading)).toEqual(['full', 'new-version', 'week-reading']);
  });

  it('shows new versions at the full scope and as the new-version story ships them', () => {
    expect(PROGRAM_SCOPES.filter(showsNewVersions)).toEqual(['full', 'new-version']);
  });

  it('shows documents, the change note and the preview only at the full scope', () => {
    expect(PROGRAM_SCOPES.filter(showsDocuments)).toEqual(['full']);
  });
});
