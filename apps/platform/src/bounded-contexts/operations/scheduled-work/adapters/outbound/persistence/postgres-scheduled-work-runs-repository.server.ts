import type {
  ScheduledWorkRunOutcome,
  ScheduledWorkRunsPort,
} from "~/bounded-contexts/operations/scheduled-work/domain/scheduled-work-run";
import type { DatabaseClient } from "~/shared/database";
import { executorOf } from "~/shared/database/index.server";

import { scheduledWorkRunsTable } from "./schema.server";

export class PostgresScheduledWorkRunsRepository implements ScheduledWorkRunsPort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  async started({
    work,
    at,
  }: Parameters<ScheduledWorkRunsPort["started"]>[0]): Promise<void> {
    await this.executor
      .insert(scheduledWorkRunsTable)
      .values({ work, lastStartedAt: at })
      .onConflictDoUpdate({
        target: scheduledWorkRunsTable.work,
        set: { lastStartedAt: at },
      });
  }

  async finished({
    work,
    at,
    outcome,
  }: Parameters<ScheduledWorkRunsPort["finished"]>[0]): Promise<void> {
    const finish = { lastFinishedAt: at, ...this.columnsOf(outcome, at) };

    await this.executor
      .insert(scheduledWorkRunsTable)
      .values({ work, lastStartedAt: at, ...finish })
      .onConflictDoUpdate({
        target: scheduledWorkRunsTable.work,
        set: finish,
      });
  }

  /** A failure names no time of success, so the one already kept stays. */
  private columnsOf(outcome: ScheduledWorkRunOutcome, at: Date) {
    return outcome.kind === "succeeded"
      ? {
          lastOutcome: outcome.kind,
          lastErrorClass: null,
          lastErrorCode: null,
          lastItemsFailed: outcome.itemsFailed,
          lastSucceededAt: at,
        }
      : {
          lastOutcome: outcome.kind,
          lastErrorClass: outcome.errorClass,
          lastErrorCode: outcome.errorCode,
          lastItemsFailed: null,
        };
  }
}
