import {
  haveOnlyListingParamsChanged,
  pageOf,
  type ListPage,
} from "~/shared/design-system/lib";

import {
  promoSignupStatusSchema,
  type PromoSignupRow,
  type PromoSignupStatus,
} from "~/bounded-contexts/sales/waitlist/public/coach-promo-signups";

export const PROMO_SIGNUP_PARAMS = {
  page: "page",
  promo: "promo",
  query: "q",
  status: "status",
} as const;

export const PROMO_SIGNUPS_PER_PAGE = 10;

export const ALL_OPTION = "all";

export type PromoStatusOption = PromoSignupStatus | typeof ALL_OPTION;

export type PromoSignupSelection = {
  promo: string;
  status: PromoStatusOption;
  query: string;
};

type PromoOption = PromoSignupRow["promo"];

type CountedFilter<Option extends string> = {
  options: readonly Option[];
  labels: Readonly<Record<Option, string>>;
};

export const PROMO_STATUS_LABELS: Readonly<Record<PromoSignupStatus, string>> =
  {
    "reduced-price": "Reduced price",
    "regular-price": "Regular price",
    "not-confirmed": "Not confirmed",
  };

export const PROMO_STATUS_BADGE_TONES: Readonly<
  Record<PromoSignupStatus, "success" | "secondary" | "muted">
> = {
  "reduced-price": "success",
  "regular-price": "secondary",
  "not-confirmed": "muted",
};

const PROMO_STATUS_OPTIONS: readonly PromoStatusOption[] = [
  ALL_OPTION,
  ...promoSignupStatusSchema.options,
];

export const PROMO_STATUS_FILTER: CountedFilter<PromoStatusOption> = {
  labels: { [ALL_OPTION]: "All statuses", ...PROMO_STATUS_LABELS },
  options: PROMO_STATUS_OPTIONS,
};

const ALL_PROMOS_LABEL = "All promos";

export function parsePromoSignupSelection(
  searchParams: URLSearchParams,
  signups: readonly PromoSignupRow[],
): PromoSignupSelection {
  const promo = searchParams.get(PROMO_SIGNUP_PARAMS.promo);
  const status = searchParams.get(PROMO_SIGNUP_PARAMS.status);

  return {
    promo:
      signups.find((signup) => signup.promo.id === promo)?.promo.id ??
      ALL_OPTION,
    query: searchParams.get(PROMO_SIGNUP_PARAMS.query) ?? "",
    status:
      PROMO_STATUS_OPTIONS.find((option) => option === status) ?? ALL_OPTION,
  };
}

export function promoOptionsOf(
  signups: readonly PromoSignupRow[],
): PromoOption[] {
  const newestFirst = [...signups].sort(
    (one, other) => Date.parse(other.signedUpAt) - Date.parse(one.signedUpAt),
  );
  const options = new Map<string, PromoOption>();

  for (const { promo } of newestFirst) {
    if (!options.has(promo.id)) {
      options.set(promo.id, promo);
    }
  }

  return [...options.values()];
}

export function promoFilterOf(
  signups: readonly PromoSignupRow[],
): CountedFilter<string> {
  const promos = promoOptionsOf(signups);

  return {
    labels: {
      [ALL_OPTION]: ALL_PROMOS_LABEL,
      ...Object.fromEntries(promos.map((promo) => [promo.id, promo.name])),
    },
    options: [ALL_OPTION, ...promos.map((promo) => promo.id)],
  };
}

function matchesPromo(signup: PromoSignupRow, promo: string): boolean {
  return promo === ALL_OPTION || signup.promo.id === promo;
}

function matchesStatus(
  signup: PromoSignupRow,
  status: PromoStatusOption,
): boolean {
  return status === ALL_OPTION || signup.status === status;
}

function matchesQuery(signup: PromoSignupRow, query: string): boolean {
  return signup.email.toLowerCase().includes(query.trim().toLowerCase());
}

export function signupsMatching(
  signups: readonly PromoSignupRow[],
  selection: PromoSignupSelection,
): PromoSignupRow[] {
  return signups.filter(
    (signup) =>
      matchesPromo(signup, selection.promo) &&
      matchesStatus(signup, selection.status) &&
      matchesQuery(signup, selection.query),
  );
}

export function statusCountsOf(
  signups: readonly PromoSignupRow[],
  selection: PromoSignupSelection,
): Record<PromoStatusOption, number> {
  const counts: Record<PromoStatusOption, number> = {
    [ALL_OPTION]: 0,
    "reduced-price": 0,
    "regular-price": 0,
    "not-confirmed": 0,
  };

  for (const signup of signupsMatching(signups, {
    ...selection,
    status: ALL_OPTION,
  })) {
    counts[ALL_OPTION] += 1;
    counts[signup.status] += 1;
  }

  return counts;
}

export function promoCountsOf(
  signups: readonly PromoSignupRow[],
  selection: PromoSignupSelection,
): Record<string, number> {
  const counts: Record<string, number> = { [ALL_OPTION]: 0 };

  for (const { promo } of signups) {
    counts[promo.id] = 0;
  }

  for (const signup of signupsMatching(signups, {
    ...selection,
    promo: ALL_OPTION,
  })) {
    counts[ALL_OPTION] += 1;
    counts[signup.promo.id] += 1;
  }

  return counts;
}

export function promoSignupPageOf(
  signups: readonly PromoSignupRow[],
  page: number,
): ListPage<PromoSignupRow> {
  return pageOf(signups, { page, perPage: PROMO_SIGNUPS_PER_PAGE });
}

const SIGNUP_DATE_LOCALE = "en-US";

export function formatSignupDate(instant: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat(SIGNUP_DATE_LOCALE, {
    day: "2-digit",
    month: "short",
    timeZone,
    year: "numeric",
  }).formatToParts(new Date(instant));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? "";

  return `${part("month")} ${part("day")}, ${part("year")}`;
}

export function signupCountLabel(count: number): string {
  return count === 1 ? "1 sign-up" : `${count} sign-ups`;
}

export function hasActivePromoSignupFilters(
  selection: PromoSignupSelection,
): boolean {
  return (
    selection.promo !== ALL_OPTION ||
    selection.status !== ALL_OPTION ||
    selection.query.trim().length > 0
  );
}

export type EmptySignupsCopy = { title: string; description: string };

export function emptySignupsCopy(empty: {
  total: number;
  selection: PromoSignupSelection;
}): EmptySignupsCopy {
  if (empty.total === 0 && !hasActivePromoSignupFilters(empty.selection)) {
    return {
      description: "Sign-ups appear here when someone joins a promo.",
      title: "No promo sign-ups yet",
    };
  }

  return {
    description: "Try a different search, promo or status.",
    title: "No sign-ups match these filters",
  };
}

export function haveOnlyPromoSignupParamsChanged(urls: {
  currentUrl: URL;
  nextUrl: URL;
}): boolean {
  return haveOnlyListingParamsChanged(
    urls.currentUrl,
    urls.nextUrl,
    Object.values(PROMO_SIGNUP_PARAMS),
  );
}
