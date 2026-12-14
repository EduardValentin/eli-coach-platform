import { describe, expect, it } from 'vitest';
import { SAMPLE_PROMO_SIGNUPS } from '../services/promoSignupSamples';
import {
  emptySignupsCopy,
  formatSignupDate,
  parsePromoSelection,
  promoCountsOf,
  promoOptionsOf,
  signupCountLabel,
  signupsMatching,
  statusCountsOf,
  type PromoSignup,
} from './promoSignups';

const SAMPLES = SAMPLE_PROMO_SIGNUPS;
const NO_FILTERS = { promo: 'all', status: 'all', query: '' } as const;

function signup(overrides: Partial<PromoSignup>): PromoSignup {
  return {
    id: 1,
    email: 'a@example.com',
    promo: { id: 'a', name: 'Promo A' },
    signedUpAt: '2026-12-01T12:00:00Z',
    status: 'not-confirmed',
    ...overrides,
  };
}

describe('signupsMatching', () => {
  it('searches emails case-insensitively, keeping the listed order', () => {
    // arrange
    const selection = { ...NO_FILTERS, query: 'ANA' };

    // act
    const emails = signupsMatching(SAMPLES, selection).map((s) => s.email);

    // assert
    expect(emails).toEqual([
      'ana.popescu@example.com',
      'ioana.dumitru@example.com',
      'diana.ilie@example.com',
      'roxana.vasile@example.com',
    ]);
  });

  it('filters by a literal plus sign', () => {
    // arrange
    const rows = [signup({ id: 1, email: 'a+b@example.com' }), signup({ id: 2, email: 'ab@example.com' })];

    // act
    const matches = signupsMatching(rows, { ...NO_FILTERS, query: '+' });

    // assert
    expect(matches.map((s) => s.id)).toEqual([1]);
  });

  it.each(['.', '%'])('matches %s as a literal character', (query) => {
    // arrange
    const rows = [
      signup({ id: 1, email: `a${query}b@example` }),
      signup({ id: 2, email: 'axb@example' }),
    ];

    // act
    const matches = signupsMatching(rows, { ...NO_FILTERS, query });

    // assert
    expect(matches.map((s) => s.id)).toEqual([1]);
  });

  it('narrows by promo and status together', () => {
    // arrange
    const rows = [
      signup({ id: 1, promo: { id: 'a', name: 'A' }, status: 'reduced-price' }),
      signup({ id: 2, promo: { id: 'b', name: 'B' }, status: 'reduced-price' }),
      signup({ id: 3, promo: { id: 'a', name: 'A' }, status: 'regular-price' }),
    ];

    // act
    const matches = signupsMatching(rows, { promo: 'a', status: 'reduced-price', query: '' });

    // assert
    expect(matches.map((s) => s.id)).toEqual([1]);
  });
});

describe('statusCountsOf', () => {
  it('ignores the chosen status', () => {
    // arrange
    const selection = { ...NO_FILTERS, status: 'reduced-price' } as const;

    // act
    const counts = statusCountsOf(SAMPLES, selection);

    // assert
    expect(counts).toEqual({
      all: 12,
      'reduced-price': 5,
      'regular-price': 3,
      'not-confirmed': 4,
    });
  });

  it('counts an email once per promo', () => {
    // arrange
    const rows = [
      signup({ id: 1, promo: { id: 'a', name: 'A' } }),
      signup({ id: 2, promo: { id: 'b', name: 'B' } }),
    ];

    // act
    const counts = statusCountsOf(rows, NO_FILTERS);

    // assert
    expect(counts.all).toBe(2);
  });
});

describe('promoCountsOf', () => {
  it('counts every promo and their total', () => {
    // arrange
    // act
    const counts = promoCountsOf(SAMPLES, NO_FILTERS);

    // assert
    expect(counts).toEqual({ all: 12, 'all-bundles-launch-1': 12 });
  });

  it('ignores the chosen promo', () => {
    // arrange
    const rows = [
      signup({ id: 1, promo: { id: 'a', name: 'A' } }),
      signup({ id: 2, promo: { id: 'a', name: 'A' } }),
      signup({ id: 3, promo: { id: 'b', name: 'B' } }),
    ];

    // act
    const counts = promoCountsOf(rows, { ...NO_FILTERS, promo: 'b' });

    // assert
    expect(counts).toEqual({ all: 3, a: 2, b: 1 });
  });

  it('respects the chosen status and the search', () => {
    // arrange
    const byStatus = { ...NO_FILTERS, status: 'not-confirmed' } as const;
    const bySearch = { ...NO_FILTERS, query: 'ana' };

    // act
    const statusCounts = promoCountsOf(SAMPLES, byStatus);
    const searchCounts = promoCountsOf(SAMPLES, bySearch);

    // assert
    expect(statusCounts).toEqual({ all: 4, 'all-bundles-launch-1': 4 });
    expect(searchCounts).toEqual({ all: 4, 'all-bundles-launch-1': 4 });
  });

  it('keeps a promo that no sign-up matches at zero', () => {
    // arrange
    const rows = [
      signup({ id: 1, email: 'x@example.com', promo: { id: 'a', name: 'A' } }),
      signup({ id: 2, email: 'y@example.com', promo: { id: 'b', name: 'B' } }),
    ];

    // act
    const counts = promoCountsOf(rows, { ...NO_FILTERS, query: 'x@' });

    // assert
    expect(counts).toEqual({ all: 1, a: 1, b: 0 });
  });
});

describe('formatSignupDate', () => {
  it("dates a late-evening UTC sign-up by the coach's day", () => {
    // arrange
    // act
    const date = formatSignupDate('2026-12-11T23:30:00Z', 'Europe/Bucharest');

    // assert
    expect(date).toBe('Dec 12, 2026');
  });

  it('pads the day to two digits', () => {
    // arrange
    // act
    const date = formatSignupDate('2026-12-09T12:00:00Z', 'Europe/Bucharest');

    // assert
    expect(date).toBe('Dec 09, 2026');
  });
});

describe('signupCountLabel', () => {
  it.each([
    [1, '1 sign-up'],
    [12, '12 sign-ups'],
  ])('reads %i as "%s"', (count, label) => {
    // arrange
    // act
    // assert
    expect(signupCountLabel(count)).toBe(label);
  });
});

describe('promoOptionsOf', () => {
  it('lists each promo once', () => {
    // arrange
    // act
    const options = promoOptionsOf(SAMPLES);

    // assert
    expect(options).toEqual([{ id: 'all-bundles-launch-1', name: 'Launch waitlist' }]);
  });

  it('orders promos by their newest sign-up', () => {
    // arrange
    const rows = [
      signup({ id: 1, promo: { id: 'old', name: 'Old' }, signedUpAt: '2026-11-01T12:00:00Z' }),
      signup({ id: 2, promo: { id: 'new', name: 'New' }, signedUpAt: '2026-12-01T12:00:00Z' }),
      signup({ id: 3, promo: { id: 'old', name: 'Old' }, signedUpAt: '2026-11-20T12:00:00Z' }),
    ];

    // act
    const ids = promoOptionsOf(rows).map((option) => option.id);

    // assert
    expect(ids).toEqual(['new', 'old']);
  });
});

describe('parsePromoSelection', () => {
  it('reads the chosen promo, status and search', () => {
    // arrange
    const params = new URLSearchParams('promo=all-bundles-launch-1&status=reduced-price&q=ana');

    // act
    const selection = parsePromoSelection(params, SAMPLES);

    // assert
    expect(selection).toEqual({ promo: 'all-bundles-launch-1', status: 'reduced-price', query: 'ana' });
  });

  it('falls back to all for an unknown promo or status', () => {
    // arrange
    const params = new URLSearchParams('promo=nope&status=nope');

    // act
    const selection = parsePromoSelection(params, SAMPLES);

    // assert
    expect(selection).toEqual(NO_FILTERS);
  });
});

describe('emptySignupsCopy', () => {
  it('says nobody signed up yet when there are no sign-ups and no filter', () => {
    // arrange
    // act
    const copy = emptySignupsCopy({ total: 0, selection: NO_FILTERS });

    // assert
    expect(copy).toEqual({
      title: 'No promo sign-ups yet',
      description: 'Sign-ups appear here when someone joins a promo.',
      offersClear: false,
    });
  });

  it.each([
    ['a search', { ...NO_FILTERS, query: 'x' }],
    ['a promo', { ...NO_FILTERS, promo: 'a' }],
    ['a status', { ...NO_FILTERS, status: 'reduced-price' as const }],
  ])('offers to clear filters when %s is active', (_, selection) => {
    // arrange
    // act
    const copy = emptySignupsCopy({ total: 0, selection });

    // assert
    expect(copy).toEqual({
      title: 'No sign-ups match these filters',
      description: 'Try a different search, promo or status.',
      offersClear: true,
    });
  });

  it('offers to clear filters when sign-ups exist but none match', () => {
    // arrange
    // act
    const copy = emptySignupsCopy({ total: 12, selection: NO_FILTERS });

    // assert
    expect(copy.title).toBe('No sign-ups match these filters');
  });
});
