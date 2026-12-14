import { randomUUID } from "node:crypto";

import type pg from "pg";

import {
  ConfirmationLink,
  WAITLIST_REDUCED_PRICING_CAP,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import { createTokenGeneratorAdapter } from "~/shared/tokens/create-token-generator-adapter.server";

import {
  insertPromoSignups,
  type PromoSignupSeed,
} from "../support/promo-signup-records";
import { ParityFailure } from "./parity-run";

export const WAITLIST_FIXTURE_VARIABLE = "PARITY_WAITLIST_FIXTURE";

// The state a confirmation link resolves to: "ready" waits for its press,
// "reserved" and "regular" are confirmed already, "invalid" was replaced.
export type ConfirmationLinkKind = "ready" | "reserved" | "regular" | "invalid";

export type WaitlistFixtureChoice =
  | { kind: "default" }
  | { kind: "reduced-entry" }
  | { kind: "promo-signups" }
  | { kind: "promo-signups-empty" }
  | { kind: "reduced-entries"; count: number };

const REDUCED_ENTRIES_PREFIX = "reduced-entries:";
const FIXTURE_CHOICES = `default, reduced-entry, promo-signups, promo-signups-empty or ${REDUCED_ENTRIES_PREFIX}<n> with n from 1 to ${WAITLIST_REDUCED_PRICING_CAP}`;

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
  returning id
`;
const INSERT_REGULAR_ENTRY = `
  insert into app.waitlist_entries (
    email, offer_slug, offer_plan, pricing_eligibility, reduced_slot,
    privacy_policy_version, marketing_consent_version, marketing_consented_at,
    updated_at, confirmed_at
  ) values ($1, $2, $3, 'regular', null, $4, $4, now(), now(), $5::timestamptz)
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
const COUNT_ENTRIES = `select count(*)::int as total from app.waitlist_entries`;
const DELETE_ENTRIES = `delete from app.waitlist_entries where email = any($1)`;

export function waitlistFixtureOf(
  value: string | undefined,
): WaitlistFixtureChoice {
  const name = value || "default";

  if (
    name === "default" ||
    name === "reduced-entry" ||
    name === "promo-signups" ||
    name === "promo-signups-empty"
  ) {
    return { kind: name };
  }

  const count = name.startsWith(REDUCED_ENTRIES_PREFIX)
    ? Number(name.slice(REDUCED_ENTRIES_PREFIX.length))
    : Number.NaN;

  if (
    Number.isInteger(count) &&
    count >= 1 &&
    count <= WAITLIST_REDUCED_PRICING_CAP
  ) {
    return { kind: "reduced-entries", count };
  }

  throw new ParityFailure(
    `${WAITLIST_FIXTURE_VARIABLE} is "${name}"; use ${FIXTURE_CHOICES}.`,
  );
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
    if ((await this.insertReducedEntry(email)) === null) {
      throw new ParityFailure(
        `No reduced-price spot is free for ${email}; the local database already holds ${WAITLIST_REDUCED_PRICING_CAP}.`,
      );
    }
  }

  // Leaves the campaign with exactly these reduced-price entries, so a local
  // database that already holds others cannot shift a spots counter unnoticed.
  async holdExactlyReducedEntries(emails: readonly string[]): Promise<void> {
    for (const email of emails) {
      await this.insertReducedEntry(email);
    }

    const { rows } = await this.pool.query<{ taken: number }>(
      COUNT_REDUCED_ENTRIES,
      [this.campaignSlug],
    );
    const taken = rows[0]?.taken ?? 0;

    if (taken !== emails.length) {
      throw new ParityFailure(
        `The campaign holds ${taken} reduced-price entries, not the ${emails.length} this run needs.`,
      );
    }
  }

  // Leaves the table with exactly these sign-ups, so rows from elsewhere
  // cannot change the list a capture reads.
  async holdExactlyPromoSignups(
    rows: readonly PromoSignupSeed[],
  ): Promise<void> {
    await insertPromoSignups(this.pool, rows);

    const { rows: counted } = await this.pool.query<{ total: number }>(
      COUNT_ENTRIES,
    );
    const total = counted[0]?.total ?? 0;

    if (total !== rows.length) {
      throw new ParityFailure(
        `The waitlist table holds ${total} entries, not the ${rows.length} this run needs.`,
      );
    }
  }

  // The link of the emailed confirmation. A "ready" link's entry takes no
  // spot until it is confirmed.
  async issueConfirmationLink(
    email: string,
    kind: ConfirmationLinkKind,
  ): Promise<string> {
    const entryId = await this.insertEntryFor(email, kind);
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
      kind === "invalid" ? "replaced" : link.state,
      link.createdAt,
      link.expiresAt,
    ]);

    return rawToken;
  }

  async removeEntries(emails: readonly string[]): Promise<number> {
    const { rowCount } = await this.pool.query(DELETE_ENTRIES, [emails]);

    return rowCount ?? 0;
  }

  private async insertEntryFor(
    email: string,
    kind: ConfirmationLinkKind,
  ): Promise<number> {
    const entryId =
      kind === "reserved"
        ? await this.insertReducedEntry(email)
        : await this.insertRegularEntry(email, kind);

    if (entryId === null) {
      throw new ParityFailure(
        `No waitlist entry was created for ${email}; the local database may hold ${WAITLIST_REDUCED_PRICING_CAP} reduced-price spots already.`,
      );
    }

    return entryId;
  }

  private async insertRegularEntry(
    email: string,
    kind: ConfirmationLinkKind,
  ): Promise<number | null> {
    const { rows } = await this.pool.query<{ id: number }>(
      INSERT_REGULAR_ENTRY,
      [
        email,
        this.campaignSlug,
        this.offerPlan,
        FIXTURE_CONSENT_VERSION,
        kind === "regular" ? new Date() : null,
      ],
    );

    return rows[0]?.id ?? null;
  }

  private async insertReducedEntry(email: string): Promise<number | null> {
    const { rows } = await this.pool.query<{ id: number }>(
      INSERT_CONFIRMED_REDUCED_ENTRY,
      [
        email,
        this.campaignSlug,
        this.offerPlan,
        WAITLIST_REDUCED_PRICING_CAP,
        FIXTURE_CONSENT_VERSION,
      ],
    );

    return rows[0]?.id ?? null;
  }
}
