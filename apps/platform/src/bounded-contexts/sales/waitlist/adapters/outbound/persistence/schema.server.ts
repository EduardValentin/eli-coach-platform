import {
  check,
  index,
  integer,
  serial,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql, type SQL } from "drizzle-orm";
import { appSchema } from "~/shared/database";
import {
  WAITLIST_REDUCED_PRICING_CAP,
  type ConfirmationLinkState,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";

export const waitlistEntryConstraints = {
  emailPerOffer: "waitlist_entries_email_offer_unique",
  reducedSlotPerOffer: "waitlist_entries_offer_reduced_slot_unique",
  reducedSlotRange: "waitlist_entries_reduced_slot_range",
  reducedSlotMatchesPricing: "waitlist_entries_reduced_slot_matches_pricing",
} as const;

export const waitlistEntriesTable = appSchema.table(
  "waitlist_entries",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 320 }).notNull(),
    campaignSlug: varchar("offer_slug", { length: 96 })
      .notNull()
      .default("all-bundles-launch-1"),
    offerPlan: varchar("offer_plan", { length: 32 })
      .notNull()
      .default("all-bundles"),
    pricingEligibility: varchar("pricing_eligibility", {
      length: 32,
    }).notNull(),
    reducedSlot: integer("reduced_slot"),
    privacyPolicyVersion: varchar("privacy_policy_version", {
      length: 64,
    }).notNull(),
    marketingConsentVersion: varchar("marketing_consent_version", {
      length: 64,
    }).notNull(),
    marketingConsentedAt: timestamp("marketing_consented_at", {
      withTimezone: true,
    }).notNull(),
    utmSource: varchar("utm_source", { length: 255 }),
    utmMedium: varchar("utm_medium", { length: 255 }),
    utmCampaign: varchar("utm_campaign", { length: 255 }),
    utmContent: varchar("utm_content", { length: 255 }),
    utmTerm: varchar("utm_term", { length: 255 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    // Defaults to now() so the previous release, which never writes it, keeps
    // inserting confirmed entries and every entry older than this column
    // counts as confirmed; this release always writes it explicitly.
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [
    index("waitlist_entries_created_at_idx").on(table.createdAt),
    index("waitlist_entries_offer_slug_idx").on(table.campaignSlug),
    index("waitlist_entries_pricing_eligibility_idx").on(
      table.pricingEligibility,
    ),
    uniqueIndex(waitlistEntryConstraints.emailPerOffer).on(
      table.email,
      table.campaignSlug,
    ),
    uniqueIndex(waitlistEntryConstraints.reducedSlotPerOffer).on(
      table.campaignSlug,
      table.reducedSlot,
    ),
    check(
      waitlistEntryConstraints.reducedSlotRange,
      sql`${table.reducedSlot} between 1 and ${sql.raw(String(WAITLIST_REDUCED_PRICING_CAP))}`,
    ),
    check(
      waitlistEntryConstraints.reducedSlotMatchesPricing,
      sql`(${table.pricingEligibility} = 'reduced') = (${table.reducedSlot} is not null)`,
    ),
  ],
);

const CONFIRMATION_LINK_STATES = [
  "valid",
  "replaced",
  "undelivered",
] as const satisfies readonly ConfirmationLinkState[];

export const waitlistConfirmationLinksTable = appSchema.table(
  "waitlist_confirmation_links",
  {
    id: uuid("id").primaryKey(),
    entryId: integer("entry_id")
      .notNull()
      .references(() => waitlistEntriesTable.id, { onDelete: "cascade" }),
    tokenSha256: varchar("token_sha256", { length: 64 }).notNull(),
    state: varchar("state", {
      enum: CONFIRMATION_LINK_STATES,
      length: 16,
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("waitlist_confirmation_links_token_sha256_unique").on(
      table.tokenSha256,
    ),
    index("waitlist_confirmation_links_entry_id_idx").on(table.entryId),
    check(
      "waitlist_confirmation_links_token_sha256_hex",
      sql`${table.tokenSha256} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "waitlist_confirmation_links_state_check",
      sql`${table.state} in (${quotedList(CONFIRMATION_LINK_STATES)})`,
    ),
    check(
      "waitlist_confirmation_links_expires_after_creation",
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
  ],
);

function quotedList(values: readonly string[]): SQL {
  return sql.raw(values.map((value) => `'${value}'`).join(", "));
}
