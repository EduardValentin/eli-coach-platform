export type PromoSignupStatus =
  | 'reduced-price'
  | 'regular-price'
  | 'not-confirmed';

export type PromoSignup = {
  id: number;
  email: string;
  promo: { id: string; name: string };
  signedUpAt: string;
  status: PromoSignupStatus;
};

export type PromoOption = PromoSignup['promo'];

export type PromoSelection = {
  promo: string;
  status: PromoSignupStatus | 'all';
  query: string;
};

export type PromoStatusCounts = Record<PromoSignupStatus | 'all', number>;

export const PROMO_STATUS_LABELS: Record<PromoSignupStatus, string> = {
  'reduced-price': 'Reduced price',
  'regular-price': 'Regular price',
  'not-confirmed': 'Not confirmed',
};

export const PROMO_STATUSES = Object.keys(
  PROMO_STATUS_LABELS,
) as PromoSignupStatus[];

function matchesPromo(signup: PromoSignup, promo: string): boolean {
  return promo === 'all' || signup.promo.id === promo;
}

function matchesQuery(signup: PromoSignup, query: string): boolean {
  return signup.email.toLowerCase().includes(query.trim().toLowerCase());
}

export function signupsMatching(
  signups: readonly PromoSignup[],
  selection: PromoSelection,
): PromoSignup[] {
  return signups.filter(
    (signup) =>
      matchesPromo(signup, selection.promo) &&
      matchesQuery(signup, selection.query) &&
      (selection.status === 'all' || signup.status === selection.status),
  );
}

export function statusCountsOf(
  signups: readonly PromoSignup[],
  selection: PromoSelection,
): PromoStatusCounts {
  const counts: PromoStatusCounts = {
    all: 0,
    'reduced-price': 0,
    'regular-price': 0,
    'not-confirmed': 0,
  };

  for (const signup of signupsMatching(signups, { ...selection, status: 'all' })) {
    counts.all += 1;
    counts[signup.status] += 1;
  }

  return counts;
}

export function promoCountsOf(
  signups: readonly PromoSignup[],
  selection: PromoSelection,
): Record<string, number> {
  const counts: Record<string, number> = { all: 0 };
  for (const { id } of promoOptionsOf(signups)) counts[id] = 0;

  for (const signup of signupsMatching(signups, { ...selection, promo: 'all' })) {
    counts.all += 1;
    counts[signup.promo.id] += 1;
  }

  return counts;
}

export function promoOptionsOf(signups: readonly PromoSignup[]): PromoOption[] {
  const newestFirst = [...signups].sort(
    (a, b) => Date.parse(b.signedUpAt) - Date.parse(a.signedUpAt),
  );
  const options = new Map<string, PromoOption>();

  for (const { promo } of newestFirst) {
    if (!options.has(promo.id)) options.set(promo.id, promo);
  }

  return [...options.values()];
}

export function formatSignupDate(signedUpAt: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    timeZone,
  }).formatToParts(new Date(signedUpAt));
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';

  return `${read('month')} ${read('day')}, ${read('year')}`;
}

export function signupCountLabel(count: number): string {
  return count === 1 ? '1 sign-up' : `${count} sign-ups`;
}

export function parsePromoSelection(
  params: URLSearchParams,
  signups: readonly PromoSignup[],
): PromoSelection {
  const promo = params.get('promo') ?? 'all';
  const status = params.get('status');

  return {
    promo: promoOptionsOf(signups).some((option) => option.id === promo)
      ? promo
      : 'all',
    status: PROMO_STATUSES.find((candidate) => candidate === status) ?? 'all',
    query: params.get('q') ?? '',
  };
}

export function hasActiveFilters(selection: PromoSelection): boolean {
  return (
    selection.promo !== 'all' ||
    selection.status !== 'all' ||
    selection.query.trim() !== ''
  );
}

export function emptySignupsCopy({
  total,
  selection,
}: {
  total: number;
  selection: PromoSelection;
}): { title: string; description: string; offersClear: boolean } {
  if (total === 0 && !hasActiveFilters(selection)) {
    return {
      title: 'No promo sign-ups yet',
      description: 'Sign-ups appear here when someone joins a promo.',
      offersClear: false,
    };
  }

  return {
    title: 'No sign-ups match these filters',
    description: 'Try a different search, promo or status.',
    offersClear: true,
  };
}
