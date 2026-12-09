import { randomUUID } from "node:crypto";

import type pg from "pg";

import {
  ConfirmationLink,
  WAITLIST_REDUCED_PRICING_CAP,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import { createTokenGeneratorAdapter } from "~/shared/tokens/create-token-generator-adapter.server";

import { ParityFailure } from "./parity-run";

export const WAITLIST_FIXTURE_VARIABLE = "PARITY_WAITLIST_FIXTURE";

const FIXTURES = ["default", "reduced-entry", "closed"] as const;

export type WaitlistFixtureName = (typeof FIXTURES)[number];

// Same defaults as the waitlist component's configuration, which the app
// reads from these variables.
const CAMPAIGN_SLUG_DEFAULT = "all-bundles-launch-1";
const OFFER_PLAN_DEFAULT = "all-bundles";
const FIXTURE_CONSENT_VERSION = "parity";

// The lowest free slot, as the confirmation of a waitlist entry takes it.
const INSERT_CONFIRMED_REDUCED_ENTRY = `
  insert into app.waitlist_entries (
    email, offer_slug, offer_plan, pricing_eligibility, reduced_slot,
    privacy_policy_version, marketing_consent_version, marketing_consented_at,
    updated_at, confirmed_at
  )
  select $1::varchar, $2::varchar, $3::varchar, 'reduced', slot, $5::varchar,
    $5::varchar, now(), now(), now()
  from generate_series(1, $4::int) as slot
  where not exists (
    select 1 from app.waitlist_entries
    where offer_slug = $2::varchar and reduced_slot = slot
  )
  order by slot
  limit 1
`;
const INSERT_UNCONFIRMED_ENTRY = `
  insert into app.waitlist_entries (
    email, offer_slug, offer_plan, pricing_eligibility, reduced_slot,
    privacy_policy_version, marketing_consent_version, marketing_consented_at,
    updated_at, confirmed_at
  ) values ($1, $2, $3, 'regular', null, $4, $4, now(), now(), null)
  returning id
`;
const INSERT_CONFIRMATION_LINK = `
  insert into app.waitlist_confirmation_links (
    id, entry_id, token_sha256, state, created_at, expires_at
  ) values ($1, $2, $3, $4, $5, $6)
`;
const COUNT_REDUCED_ENTRIES = `
  select count(*)::int as taken from app.waitlist_entries
  where offer_slug = $1 and pricing_eligibility = 'reduced'
`;
const DELETE_ENTRIES = `delete from app.waitlist_entries where email = any($1)`;

export function waitlistFixtureOf(
  value: string | undefined,
): WaitlistFixtureName {
  const name = value || "default";
  const fixture = FIXTURES.find((candidate) => candidate === name);

  if (!fixture) {
    throw new ParityFailure(
      `${WAITLIST_FIXTURE_VARIABLE} is "${name}"; use ${FIXTURES.join(", ")}.`,
    );
  }

  return fixture;
}

// A signup is only confirmed through the link in its email, which this setup
// cannot read without the e2e mail capture, so the confirmed entries are
// written as that confirmation would leave them.
export class WaitlistFixture {
  private readonly campaignSlug =
    process.env.WAITLIST_ACTIVE_CAMPAIGN_SLUG || CAMPAIGN_SLUG_DEFAULT;
  private readonly offerPlan =
    process.env.WAITLIST_ACTIVE_OFFER_PLAN || OFFER_PLAN_DEFAULT;

  constructor(private readonly pool: pg.Pool) {}

  async confirmReducedEntry(email: string): Promise<void> {
    if (!(await this.insertReducedEntry(email))) {
      throw new ParityFailure(
        `No reduced-price spot is free for ${email}; the local database already holds ${WAITLIST_REDUCED_PRICING_CAP}.`,
      );
    }
  }

  async closeReducedPricing(emails: readonly string[]): Promise<string[]> {
    const created: string[] = [];

    for (const email of emails) {
      if (await this.insertReducedEntry(email)) created.push(email);
    }

    const { rows } = await this.pool.query<{ taken: number }>(
      COUNT_REDUCED_ENTRIES,
      [this.campaignSlug],
    );

    if ((rows[0]?.taken ?? 0) < WAITLIST_REDUCED_PRICING_CAP) {
      throw new ParityFailure(
        `Reduced-price spots are still open after ${created.length} signups.`,
      );
    }

    return created;
  }

  // The link of the emailed confirmation, for an entry that takes no spot
  // until it is confirmed.
  async issueConfirmationLink(email: string): Promise<string> {
    const { rows } = await this.pool.query<{ id: number }>(
      INSERT_UNCONFIRMED_ENTRY,
      [email, this.campaignSlug, this.offerPlan, FIXTURE_CONSENT_VERSION],
    );
    const entryId = rows[0]?.id;

    if (entryId === undefined) {
      throw new ParityFailure(`No waitlist entry was created for ${email}.`);
    }

    const { rawToken, sha256 } = createTokenGeneratorAdapter().create();
    const link = ConfirmationLink.issued({
      at: new Date(),
      entryId,
      id: randomUUID(),
      tokenSha256: sha256,
    });
    await this.pool.query(INSERT_CONFIRMATION_LINK, [
      link.id,
      link.entryId,
      link.tokenSha256,
      link.state,
      link.createdAt,
      link.expiresAt,
    ]);

    return rawToken;
  }

  async removeEntries(emails: readonly string[]): Promise<number> {
    const { rowCount } = await this.pool.query(DELETE_ENTRIES, [emails]);

    return rowCount ?? 0;
  }

  private async insertReducedEntry(email: string): Promise<boolean> {
    const { rowCount } = await this.pool.query(INSERT_CONFIRMED_REDUCED_ENTRY, [
      email,
      this.campaignSlug,
      this.offerPlan,
      WAITLIST_REDUCED_PRICING_CAP,
      FIXTURE_CONSENT_VERSION,
    ]);

    return rowCount === 1;
  }
}
