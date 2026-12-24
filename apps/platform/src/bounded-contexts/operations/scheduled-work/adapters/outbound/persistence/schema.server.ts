import { sql } from "drizzle-orm";
import { check, integer, text, timestamp } from "drizzle-orm/pg-core";

import { appSchema } from "~/shared/database";

export const scheduledWorkRunsTable = appSchema.table(
  "scheduled_work_runs",
  {
    work: text("work").primaryKey(),
    lastStartedAt: timestamp("last_started_at", {
      withTimezone: true,
    }).notNull(),
    lastFinishedAt: timestamp("last_finished_at", { withTimezone: true }),
    lastOutcome: text("last_outcome"),
    lastErrorClass: text("last_error_class"),
    lastErrorCode: text("last_error_code"),
    lastSucceededAt: timestamp("last_succeeded_at", { withTimezone: true }),
    lastItemsFailed: integer("last_items_failed"),
  },
  (table) => [
    check(
      "scheduled_work_runs_last_outcome_check",
      sql`${table.lastOutcome} in ('succeeded', 'failed')`,
    ),
    check(
      "scheduled_work_runs_last_items_failed_check",
      sql`${table.lastItemsFailed} >= 0`,
    ),
  ],
);
