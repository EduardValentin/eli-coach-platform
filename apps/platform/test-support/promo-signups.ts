import type {
  PromoSignupRow,
  PromoSignupStatus,
} from "~/bounded-contexts/sales/waitlist/public/coach-promo-signups";

const LAUNCH_PROMO = { id: "all-bundles-launch-1", name: "Launch waitlist" };

const SAMPLE_ROWS: readonly [string, string, PromoSignupStatus][] = [
  ["ana.popescu@example.com", "2026-12-12", "reduced-price"],
  ["maria.ionescu@example.com", "2026-12-11", "not-confirmed"],
  ["elena.marin@example.com", "2026-12-10", "reduced-price"],
  ["ioana.dumitru@example.com", "2026-12-09", "regular-price"],
  ["andreea.stan@example.com", "2026-12-08", "reduced-price"],
  ["bianca.radu@example.com", "2026-12-07", "not-confirmed"],
  ["carla.matei@example.com", "2026-12-06", "reduced-price"],
  ["diana.ilie@example.com", "2026-12-05", "regular-price"],
  ["sofia.georgescu@example.com", "2026-12-04", "not-confirmed"],
  ["irina.toma@example.com", "2026-12-03", "reduced-price"],
  ["alexandra.pop@example.com", "2026-12-02", "regular-price"],
  ["roxana.vasile@example.com", "2026-12-01", "not-confirmed"],
];

export const SAMPLE_PROMO_SIGNUPS: readonly PromoSignupRow[] = SAMPLE_ROWS.map(
  ([email, day, status], index) => ({
    email,
    id: SAMPLE_ROWS.length - index,
    promo: LAUNCH_PROMO,
    signedUpAt: `${day}T12:00:00Z`,
    status,
  }),
);
