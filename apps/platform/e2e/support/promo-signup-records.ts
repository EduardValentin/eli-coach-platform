import type pg from "pg";

import type { PromoSignupStatus } from "~/bounded-contexts/sales/waitlist/public/coach-promo-signups";

export type PromoSignupSeed = {
  email: string;
  signedUpAt: Date;
  status: PromoSignupStatus;
};

const CAMPAIGN_SLUG = "all-bundles-launch-1";
const CONSENT_VERSION = "e2e";
const CONFIRMATION_DELAY_MS = 60 * 60 * 1000;
const INSERT_SIGNUP = `
  insert into app.waitlist_entries (
    email, offer_slug, pricing_eligibility, reduced_slot,
    privacy_policy_version, marketing_consent_version,
    marketing_consented_at, created_at, updated_at, confirmed_at
  ) values ($1, $2, $3, $4, $5, $5, $6, $6, $6, $7)
`;

export async function insertPromoSignups(
  pool: pg.Pool,
  rows: readonly PromoSignupSeed[],
): Promise<void> {
  let nextReducedSlot = 1;

  for (const row of rows) {
    const isReduced = row.status === "reduced-price";
    const confirmedAt =
      row.status === "not-confirmed"
        ? null
        : new Date(row.signedUpAt.getTime() + CONFIRMATION_DELAY_MS);

    await pool.query(INSERT_SIGNUP, [
      row.email,
      CAMPAIGN_SLUG,
      isReduced ? "reduced" : "regular",
      isReduced ? nextReducedSlot++ : null,
      CONSENT_VERSION,
      row.signedUpAt,
      confirmedAt,
    ]);
  }
}
