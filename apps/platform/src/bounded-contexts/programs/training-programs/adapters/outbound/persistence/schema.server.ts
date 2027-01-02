import { appSchema } from "~/shared/database";
import {
  CLIENT_LEVELS,
  MAX_OWN_FORMULA_NAME_LENGTH,
  PROGRAM_LANGUAGES,
  VERSION_STATUSES,
  type GuideTexts,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import { sql, type SQL } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  integer,
  jsonb,
  numeric,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { accountsTable } from "~/bounded-contexts/access/accounts/adapters/outbound/persistence/schema.server";
import { clientsTable } from "~/bounded-contexts/clients/clients/adapters/outbound/persistence/schema.server";

const OWN_FORMULA_NUMBER = { precision: 7, scale: 2, mode: "number" } as const;

export const programsConstraints = {
  programPerClient: "programs_client_id_unique",
  draftPerProgram: "program_versions_draft_per_program_unique",
  publishedPerProgram: "program_versions_published_per_program_unique",
} as const;

export const programsTable = appSchema.table(
  "programs",
  {
    id: uuid("id").primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clientsTable.id),
    goal: text("goal").notNull(),
    level: varchar("level", { enum: CLIENT_LEVELS, length: 16 }).notNull(),
    language: varchar("language", {
      enum: PROGRAM_LANGUAGES,
      length: 2,
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    dayOne: timestamp("day_one", { withTimezone: true }),
  },
  (table) => [
    unique(programsConstraints.programPerClient).on(table.clientId),
    check(
      "programs_goal_check",
      sql`${table.goal} = btrim(${table.goal}) and ${table.goal} <> ''`,
    ),
    check(
      "programs_level_check",
      sql`${table.level} in (${quotedList(CLIENT_LEVELS)})`,
    ),
    check(
      "programs_language_check",
      sql`${table.language} in (${quotedList(PROGRAM_LANGUAGES)})`,
    ),
  ],
);

export const programVersionsTable = appSchema.table(
  "program_versions",
  {
    programId: uuid("program_id")
      .notNull()
      .references(() => programsTable.id),
    number: integer("number").notNull(),
    status: varchar("status", { enum: VERSION_STATUSES, length: 16 }).notNull(),
    content: jsonb("content").notNull(),
    guideTexts: jsonb("guide_texts").$type<GuideTexts>().notNull().default({}),
    changeNote: text("change_note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.programId, table.number] }),
    uniqueIndex(programsConstraints.draftPerProgram)
      .on(table.programId)
      .where(sql`${table.status} = 'draft'`),
    uniqueIndex(programsConstraints.publishedPerProgram)
      .on(table.programId)
      .where(sql`${table.status} = 'published'`),
    check("program_versions_number_check", sql`${table.number} >= 1`),
    check(
      "program_versions_status_check",
      sql`${table.status} in (${quotedList(VERSION_STATUSES)})`,
    ),
    check(
      "program_versions_content_check",
      sql`jsonb_typeof(${table.content}) = 'object'`,
    ),
    check(
      "program_versions_published_at_check",
      sql`(${table.status} = 'draft') = (${table.publishedAt} is null)`,
    ),
  ],
);

export const whatChangedDismissalsTable = appSchema.table(
  "program_what_changed_dismissals",
  {
    programId: uuid("program_id").notNull(),
    versionNumber: integer("version_number").notNull(),
    dismissedAt: timestamp("dismissed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.programId, table.versionNumber] }),
    foreignKey({
      name: "program_what_changed_dismissals_version_fk",
      columns: [table.programId, table.versionNumber],
      foreignColumns: [
        programVersionsTable.programId,
        programVersionsTable.number,
      ],
    }),
  ],
);

export const recipeSwapsTable = appSchema.table(
  "program_recipe_swaps",
  {
    programId: uuid("program_id").notNull(),
    versionNumber: integer("version_number").notNull(),
    day: date("day", { mode: "string" }).notNull(),
    placedRecipeId: text("placed_recipe_id").notNull(),
    alternativeId: text("alternative_id").notNull(),
    swappedAt: timestamp("swapped_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({
      name: "program_recipe_swaps_pk",
      columns: [
        table.programId,
        table.versionNumber,
        table.day,
        table.placedRecipeId,
      ],
    }),
    foreignKey({
      name: "program_recipe_swaps_version_fk",
      columns: [table.programId, table.versionNumber],
      foreignColumns: [
        programVersionsTable.programId,
        programVersionsTable.number,
      ],
    }).onDelete("cascade"),
  ],
);

export const ownFormulasConstraints = {
  nameUnique: "own_formulas_owner_name_unique",
} as const;

export const ownFormulasTable = appSchema.table(
  "own_formulas",
  {
    id: uuid("id").primaryKey(),
    ownerAccountId: uuid("owner_account_id")
      .notNull()
      .references(() => accountsTable.id),
    name: varchar("name", { length: MAX_OWN_FORMULA_NAME_LENGTH }).notNull(),
    weightMultiplier: numeric(
      "weight_multiplier",
      OWN_FORMULA_NUMBER,
    ).notNull(),
    heightMultiplier: numeric(
      "height_multiplier",
      OWN_FORMULA_NUMBER,
    ).notNull(),
    ageMultiplier: numeric("age_multiplier", OWN_FORMULA_NUMBER).notNull(),
    constant: numeric("constant", OWN_FORMULA_NUMBER).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex(ownFormulasConstraints.nameUnique).on(
      table.ownerAccountId,
      sql`lower(btrim(${table.name}))`,
    ),
  ],
);

function quotedList(values: readonly string[]): SQL {
  return sql.raw(values.map((value) => `'${value}'`).join(", "));
}
