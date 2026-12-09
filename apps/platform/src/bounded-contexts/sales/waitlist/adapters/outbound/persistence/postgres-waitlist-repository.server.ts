import {
  WAITLIST_REDUCED_PRICING_CAP,
  type WaitlistEntriesPort,
  type WaitlistEntryConfirmation,
  type WaitlistRegistration,
  type WaitlistSignupPricing,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import type { DatabaseClient } from "~/shared/database";
import { executorOf, inSavepoint } from "~/shared/database/index.server";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { waitlistEntriesTable } from "./schema.server";
import {
  rejectsDuplicateSignup,
  rejectsReducedSlot,
} from "./signup-constraint-violations.server";

type RegisterOptions = Parameters<WaitlistEntriesPort["register"]>[0];

type EntryPlacement =
  | { pricing: "reduced"; reducedSlot: number }
  | { pricing: "regular"; reducedSlot: null };

type InsertedEntryRow = {
  id: number;
};

type RefreshedEntryRow = {
  confirmed: boolean;
  id: number;
};

type FreeReducedSlotRow = {
  reducedSlot: number;
};

export class PostgresWaitlistRepository implements WaitlistEntriesPort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  async tierForEmail(email: string): Promise<WaitlistSignupPricing> {
    const reducedAllocations = await this.executor
      .select({ id: waitlistEntriesTable.id })
      .from(waitlistEntriesTable)
      .where(
        and(
          eq(waitlistEntriesTable.email, email),
          eq(waitlistEntriesTable.pricingEligibility, "reduced"),
        ),
      )
      .limit(1);

    return reducedAllocations.length > 0 ? "reduced" : "regular";
  }

  async tiersForEmails(
    emails: readonly string[],
  ): Promise<ReadonlyMap<string, WaitlistSignupPricing>> {
    if (emails.length === 0) {
      return new Map();
    }

    const reducedRows = await this.executor
      .selectDistinct({ email: waitlistEntriesTable.email })
      .from(waitlistEntriesTable)
      .where(
        and(
          inArray(waitlistEntriesTable.email, emails),
          eq(waitlistEntriesTable.pricingEligibility, "reduced"),
        ),
      );
    const reduced = new Set(reducedRows.map((row) => row.email));

    return new Map(
      emails.map((email) => [
        email,
        reduced.has(email) ? "reduced" : "regular",
      ]),
    );
  }

  async countReducedPricingAllocations(options: {
    campaignSlug: string;
  }): Promise<number> {
    const [result] = await this.executor
      .select({ entryCount: count() })
      .from(waitlistEntriesTable)
      .where(
        and(
          eq(waitlistEntriesTable.campaignSlug, options.campaignSlug),
          eq(waitlistEntriesTable.pricingEligibility, "reduced"),
        ),
      );

    return result?.entryCount ?? 0;
  }

  async register(options: RegisterOptions): Promise<WaitlistRegistration> {
    return this.executor.transaction(
      async (transaction) => {
        await lockCampaignAllocations(transaction, options.offer.campaignSlug);

        const existing = await refreshConsentEvidence(transaction, options);

        if (existing) {
          return existing;
        }

        try {
          return await insertUnconfirmedEntry(transaction, options);
        } catch (error) {
          if (rejectsDuplicateSignup(error)) {
            return requireRefreshedEntry(transaction, options);
          }

          throw error;
        }
      },
      { isolationLevel: "read committed" },
    );
  }

  async confirm(options: {
    at: Date;
    entryId: number;
  }): Promise<WaitlistEntryConfirmation> {
    return this.executor.transaction(
      async (transaction) => {
        const [unlocked] = await transaction
          .select({ campaignSlug: waitlistEntriesTable.campaignSlug })
          .from(waitlistEntriesTable)
          .where(eq(waitlistEntriesTable.id, options.entryId))
          .limit(1);

        if (!unlocked) {
          return { status: "not_found" };
        }

        await lockCampaignAllocations(transaction, unlocked.campaignSlug);

        const [entry] = await transaction
          .select({
            confirmedAt: waitlistEntriesTable.confirmedAt,
            email: waitlistEntriesTable.email,
            pricing: waitlistEntriesTable.pricingEligibility,
          })
          .from(waitlistEntriesTable)
          .where(eq(waitlistEntriesTable.id, options.entryId))
          .limit(1);

        if (!entry) {
          return { status: "not_found" };
        }

        if (entry.confirmedAt !== null) {
          return {
            status: "already_confirmed",
            pricing: this.pricingOf(entry.pricing),
          };
        }

        const pricing = await allocateAndConfirm(transaction, {
          at: options.at,
          campaignSlug: unlocked.campaignSlug,
          entryId: options.entryId,
        });

        return { status: "confirmed", email: entry.email, pricing };
      },
      { isolationLevel: "read committed" },
    );
  }

  private pricingOf(pricingEligibility: string): WaitlistSignupPricing {
    return pricingEligibility === "reduced" ? "reduced" : "regular";
  }
}

async function lockCampaignAllocations(
  transaction: DatabaseClient,
  campaignSlug: string,
): Promise<void> {
  await transaction.execute(sql`
    select pg_advisory_xact_lock(
      hashtextextended(${`waitlist_entries:${campaignSlug}`}, 0)
    )
  `);
}

async function insertUnconfirmedEntry(
  transaction: DatabaseClient,
  options: RegisterOptions,
): Promise<WaitlistRegistration> {
  return inSavepoint(transaction, async (savepoint) => {
    const inserted = await savepoint.execute<InsertedEntryRow>(sql`
      insert into app.waitlist_entries (
        email,
        offer_slug,
        offer_plan,
        pricing_eligibility,
        reduced_slot,
        privacy_policy_version,
        marketing_consent_version,
        marketing_consented_at,
        updated_at,
        confirmed_at
      )
      values (
        ${options.normalizedEmail},
        ${options.offer.campaignSlug},
        ${options.offer.plan},
        'regular',
        null,
        ${options.consentVersions.privacyPolicyVersion},
        ${options.consentVersions.marketingConsentVersion},
        now(),
        now(),
        null
      )
      returning id
    `);
    const [row] = inserted.rows;

    if (!row) {
      throw new Error("The waitlist entry insert returned no row.");
    }

    return { entryId: row.id, status: "registered" };
  });
}

async function refreshConsentEvidence(
  transaction: DatabaseClient,
  options: RegisterOptions,
): Promise<WaitlistRegistration | null> {
  const refreshed = await transaction.execute<RefreshedEntryRow>(sql`
    update app.waitlist_entries
    set privacy_policy_version = ${options.consentVersions.privacyPolicyVersion},
      marketing_consent_version = ${options.consentVersions.marketingConsentVersion},
      marketing_consented_at = now(),
      updated_at = now()
    where email = ${options.normalizedEmail}
      and offer_slug = ${options.offer.campaignSlug}
    returning id, confirmed_at is not null as "confirmed"
  `);
  const [row] = refreshed.rows;

  if (!row) {
    return null;
  }

  return {
    entryId: row.id,
    status: row.confirmed ? "already_confirmed" : "already_unconfirmed",
  };
}

async function requireRefreshedEntry(
  transaction: DatabaseClient,
  options: RegisterOptions,
): Promise<WaitlistRegistration> {
  const refreshed = await refreshConsentEvidence(transaction, options);

  if (!refreshed) {
    throw new Error("The duplicate waitlist entry could not be read.");
  }

  return refreshed;
}

async function allocateAndConfirm(
  transaction: DatabaseClient,
  entry: { at: Date; campaignSlug: string; entryId: number },
): Promise<WaitlistSignupPricing> {
  const reducedSlot = await findLowestFreeReducedSlot(
    transaction,
    entry.campaignSlug,
  );

  if (
    reducedSlot !== null &&
    (await confirmWithReducedSlot(transaction, entry, reducedSlot))
  ) {
    return "reduced";
  }

  await confirmEntry(transaction, entry, {
    pricing: "regular",
    reducedSlot: null,
  });

  return "regular";
}

async function confirmWithReducedSlot(
  transaction: DatabaseClient,
  entry: { at: Date; campaignSlug: string; entryId: number },
  reducedSlot: number,
): Promise<boolean> {
  try {
    await inSavepoint(transaction, (savepoint) =>
      confirmEntry(savepoint, entry, { pricing: "reduced", reducedSlot }),
    );

    return true;
  } catch (error) {
    if (rejectsReducedSlot(error)) {
      return false;
    }

    throw error;
  }
}

async function confirmEntry(
  transaction: DatabaseClient,
  entry: { at: Date; entryId: number },
  placement: EntryPlacement,
): Promise<void> {
  await transaction.execute(sql`
    update app.waitlist_entries
    set pricing_eligibility = ${placement.pricing},
      reduced_slot = ${placement.reducedSlot},
      confirmed_at = ${entry.at},
      updated_at = now()
    where id = ${entry.entryId}
      and confirmed_at is null
  `);
}

async function findLowestFreeReducedSlot(
  transaction: DatabaseClient,
  campaignSlug: string,
): Promise<number | null> {
  const freeSlot = await transaction.execute<FreeReducedSlotRow>(sql`
    select slot as "reducedSlot"
    from generate_series(1, ${WAITLIST_REDUCED_PRICING_CAP}::int) as slot
    where not exists (
      select 1
      from app.waitlist_entries
      where offer_slug = ${campaignSlug}
        and reduced_slot = slot
    )
    order by slot
    limit 1
  `);

  return freeSlot.rows[0]?.reducedSlot ?? null;
}
