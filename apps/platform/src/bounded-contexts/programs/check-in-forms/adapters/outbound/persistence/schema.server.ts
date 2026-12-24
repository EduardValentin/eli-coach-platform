import { appSchema } from "~/shared/database";
import { sql, type SQL } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type PgColumn,
} from "drizzle-orm/pg-core";

import type { CheckInFormDraft } from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type {
  EmailFailure,
  EmailStatus,
} from "~/bounded-contexts/programs/check-in-forms/domain/form-due-notice";
import { checkInsTable } from "~/bounded-contexts/clients/check-ins/adapters/outbound/persistence/schema.server";
import { clientsTable } from "~/bounded-contexts/clients/clients/adapters/outbound/persistence/schema.server";
import { programsTable } from "~/bounded-contexts/programs/training-programs/adapters/outbound/persistence/schema.server";

export const checkInFormsTable = appSchema.table(
  "check_in_forms",
  {
    id: uuid("id").primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clientsTable.id),
    programId: uuid("program_id")
      .notNull()
      .references(() => programsTable.id),
    sendId: uuid("send_id").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
    planWeek: integer("plan_week").notNull(),
    weeklyCallId: uuid("weekly_call_id").references(() => checkInsTable.id),
    overallFeeling: smallint("overall_feeling").notNull(),
    energy: smallint("energy").notNull(),
    sleep: smallint("sleep").notNull(),
    sessionsDone: smallint("sessions_done").notNull(),
    wentWell: text("went_well").notNull(),
    wasHard: text("was_hard").notNull(),
    pain: boolean("pain").notNull(),
    painWhere: text("pain_where"),
    painWhen: text("pain_when"),
    nutritionEase: smallint("nutrition_ease").notNull(),
    nutritionComment: text("nutrition_comment"),
    anythingElse: text("anything_else"),
    coachOpenedAt: timestamp("coach_opened_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("check_in_forms_client_id_send_id_unique").on(
      table.clientId,
      table.sendId,
    ),
    uniqueIndex("check_in_forms_client_id_weekly_call_id_unique")
      .on(table.clientId, table.weeklyCallId)
      .where(sql`${table.weeklyCallId} is not null`),
    uniqueIndex("check_in_forms_client_id_plan_week_unique")
      .on(table.clientId, table.planWeek)
      .where(sql`${table.weeklyCallId} is null`),
    check("check_in_forms_plan_week_check", sql`${table.planWeek} >= 1`),
    check(
      "check_in_forms_overall_feeling_check",
      between(table.overallFeeling, 1, 5),
    ),
    check("check_in_forms_energy_check", between(table.energy, 1, 5)),
    check("check_in_forms_sleep_check", between(table.sleep, 1, 5)),
    check(
      "check_in_forms_nutrition_ease_check",
      between(table.nutritionEase, 1, 5),
    ),
    check(
      "check_in_forms_sessions_done_check",
      between(table.sessionsDone, 0, 99),
    ),
    check(
      "check_in_forms_went_well_length_check",
      lengthBetween(table.wentWell, 2000),
    ),
    check(
      "check_in_forms_was_hard_length_check",
      lengthBetween(table.wasHard, 2000),
    ),
    check(
      "check_in_forms_pain_where_length_check",
      optionalLengthBetween(table.painWhere, 500),
    ),
    check(
      "check_in_forms_pain_when_length_check",
      optionalLengthBetween(table.painWhen, 500),
    ),
    check(
      "check_in_forms_pain_where_with_pain_check",
      sql`(${table.painWhere} is null) = (not ${table.pain})`,
    ),
    check(
      "check_in_forms_pain_when_with_pain_check",
      sql`(${table.painWhen} is null) = (not ${table.pain})`,
    ),
    check(
      "check_in_forms_nutrition_comment_length_check",
      optionalLengthBetween(table.nutritionComment, 2000),
    ),
    check(
      "check_in_forms_anything_else_length_check",
      optionalLengthBetween(table.anythingElse, 2000),
    ),
  ],
);

function between(column: PgColumn, min: number, max: number): SQL {
  return sql`${column} between ${sql.raw(String(min))} and ${sql.raw(String(max))}`;
}

function lengthBetween(column: PgColumn, maxLength: number): SQL {
  return sql`char_length(${column}) between 1 and ${sql.raw(String(maxLength))}`;
}

function optionalLengthBetween(column: PgColumn, maxLength: number): SQL {
  return sql`${column} is null or ${lengthBetween(column, maxLength)}`;
}

export const checkInFormAttachmentsTable = appSchema.table(
  "check_in_form_attachments",
  {
    id: uuid("id").primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clientsTable.id),
    sendId: uuid("send_id").notNull(),
    formId: uuid("form_id").references(() => checkInFormsTable.id),
    position: smallint("position"),
    kind: text("kind", { enum: ["image", "pdf"] }).notNull(),
    fileName: text("file_name").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    storedAt: timestamp("stored_at", { withTimezone: true }).notNull(),
    storageKey: text("storage_key").notNull(),
    keyId: text("key_id").notNull(),
  },
  (table) => [
    index("check_in_form_attachments_client_id_send_id_index").on(
      table.clientId,
      table.sendId,
    ),
    index("check_in_form_attachments_form_id_index").on(table.formId),
    index("check_in_form_attachments_unsent_stored_at_index")
      .on(table.storedAt)
      .where(sql`${table.formId} is null`),
    check(
      "check_in_form_attachments_kind_check",
      sql`${table.kind} in ('image', 'pdf')`,
    ),
    check(
      "check_in_form_attachments_size_bytes_check",
      sql`${table.sizeBytes} > 0`,
    ),
    check(
      "check_in_form_attachments_form_with_position_check",
      sql`(${table.formId} is null) = (${table.position} is null)`,
    ),
  ],
);

export const unfinishedCheckInFormsTable = appSchema.table(
  "unfinished_check_in_forms",
  {
    clientId: uuid("client_id")
      .primaryKey()
      .references(() => clientsTable.id),
    sendId: uuid("send_id").notNull(),
    answers: jsonb("answers").$type<CheckInFormDraft>().notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("unfinished_check_in_forms_changed_at_index").on(table.changedAt),
  ],
);

export const checkInFormDueNoticesTable = appSchema.table(
  "check_in_form_due_notices",
  {
    id: uuid("id").primaryKey(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clientsTable.id),
    lastFormId: uuid("last_form_id").references(() => checkInFormsTable.id),
    noticedAt: timestamp("noticed_at", { withTimezone: true }).notNull(),
    emailStatus: text("email_status").$type<EmailStatus>().notNull(),
    emailAttempts: integer("email_attempts").notNull().default(0),
    emailFirstAttemptAt: timestamp("email_first_attempt_at", {
      withTimezone: true,
    }),
    emailLastAttemptAt: timestamp("email_last_attempt_at", {
      withTimezone: true,
    }),
    emailLastFailure: text("email_last_failure").$type<EmailFailure>(),
  },
  (table) => [
    uniqueIndex("check_in_form_due_notices_client_id_last_form_id_unique")
      .on(table.clientId, table.lastFormId)
      .where(sql`${table.lastFormId} is not null`),
    uniqueIndex("check_in_form_due_notices_client_id_no_form_unique")
      .on(table.clientId)
      .where(sql`${table.lastFormId} is null`),
    index("check_in_form_due_notices_waiting_email_last_attempt_at_index")
      .on(table.emailLastAttemptAt)
      .where(sql`${table.emailStatus} = 'waiting'`),
    check(
      "check_in_form_due_notices_email_status_check",
      sql`${table.emailStatus} in ('waiting', 'sent', 'failed', 'not-needed')`,
    ),
    check(
      "check_in_form_due_notices_email_attempts_check",
      sql`${table.emailAttempts} >= 0`,
    ),
  ],
);

export const checkInFormRemindersTable = appSchema.table(
  "check_in_form_reminders",
  {
    id: uuid("id").primaryKey(),
    noticeId: uuid("notice_id")
      .notNull()
      .references(() => checkInFormDueNoticesTable.id),
    remindedAt: timestamp("reminded_at", { withTimezone: true }).notNull(),
    emailStatus: text("email_status").$type<EmailStatus>().notNull(),
    emailAttempts: integer("email_attempts").notNull().default(0),
    emailFirstAttemptAt: timestamp("email_first_attempt_at", {
      withTimezone: true,
    }),
    emailLastAttemptAt: timestamp("email_last_attempt_at", {
      withTimezone: true,
    }),
    emailLastFailure: text("email_last_failure").$type<EmailFailure>(),
  },
  (table) => [
    uniqueIndex("check_in_form_reminders_notice_id_unique").on(table.noticeId),
    index("check_in_form_reminders_waiting_email_last_attempt_at_index")
      .on(table.emailLastAttemptAt)
      .where(sql`${table.emailStatus} = 'waiting'`),
    check(
      "check_in_form_reminders_email_status_check",
      sql`${table.emailStatus} in ('waiting', 'sent', 'failed', 'not-needed')`,
    ),
    check(
      "check_in_form_reminders_email_attempts_check",
      sql`${table.emailAttempts} >= 0`,
    ),
  ],
);
