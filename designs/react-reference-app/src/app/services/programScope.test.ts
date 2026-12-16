import { describe, expect, it } from 'vitest';
import { PROGRAM_SCOPES, showsDocuments, showsNewVersions, showsVersionTexts, showsWeekReading } from './programScope';

describe('programScope', () => {
  it('lists the scopes the Dev Toggle offers', () => {
    // arrange and act
    const scopes = [...PROGRAM_SCOPES];

    // assert
    expect(scopes).toEqual(['full', 'documents', 'new-version', 'week-reading', 'version-one']);
  });

  it.each([
    ['full', { weeks: true, versions: true, documents: true, texts: true }],
    ['documents', { weeks: true, versions: true, documents: true, texts: false }],
    ['new-version', { weeks: true, versions: true, documents: false, texts: false }],
    ['week-reading', { weeks: true, versions: false, documents: false, texts: false }],
    ['version-one', { weeks: false, versions: false, documents: false, texts: false }],
  ] as const)('the %s scope', (scope, shows) => {
    // arrange and act
    const shown = {
      weeks: showsWeekReading(scope),
      versions: showsNewVersions(scope),
      documents: showsDocuments(scope),
      texts: showsVersionTexts(scope),
    };

    // assert
    expect(shown).toEqual(shows);
  });
});
