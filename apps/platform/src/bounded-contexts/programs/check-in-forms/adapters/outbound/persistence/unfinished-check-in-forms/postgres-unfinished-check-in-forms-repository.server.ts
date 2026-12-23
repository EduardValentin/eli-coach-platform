import type { DatabaseClient } from "~/shared/database";
import {
  EMPTY_CHECK_IN_FORM_DRAFT,
  UnfinishedCheckInForm,
  type UnfinishedCheckInFormsPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import { executorOf } from "~/shared/database/index.server";
import { eq, lte } from "drizzle-orm";

import { unfinishedCheckInFormsTable } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/schema.server";

// A failed query's error carries its parameters, her answers included.
const NOT_STORED_MESSAGE = "The unfinished check-in form could not be stored.";

export class PostgresUnfinishedCheckInFormsRepository implements UnfinishedCheckInFormsPort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  async findOf(clientId: string): Promise<UnfinishedCheckInForm | null> {
    const rows = await this.executor
      .select()
      .from(unfinishedCheckInFormsTable)
      .where(eq(unfinishedCheckInFormsTable.clientId, clientId));

    return rows.length === 0
      ? null
      : UnfinishedCheckInForm.reconstitute(rows[0]);
  }

  async keep(form: UnfinishedCheckInForm): Promise<void> {
    const { clientId, ...kept } = form.toSnapshot();

    await this.withoutDetails(
      this.executor
        .insert(unfinishedCheckInFormsTable)
        .values({ clientId, ...kept })
        .onConflictDoUpdate({
          target: unfinishedCheckInFormsTable.clientId,
          set: kept,
        }),
    );
  }

  async noteChange(change: {
    clientId: string;
    sendId: string;
    at: Date;
  }): Promise<void> {
    const noted = { sendId: change.sendId, changedAt: change.at };

    await this.withoutDetails(
      this.executor
        .insert(unfinishedCheckInFormsTable)
        .values({
          clientId: change.clientId,
          ...noted,
          answers: EMPTY_CHECK_IN_FORM_DRAFT,
        })
        .onConflictDoUpdate({
          target: unfinishedCheckInFormsTable.clientId,
          set: noted,
        }),
    );
  }

  async removeOf(clientId: string): Promise<void> {
    await this.executor
      .delete(unfinishedCheckInFormsTable)
      .where(eq(unfinishedCheckInFormsTable.clientId, clientId));
  }

  async removeChangedUntil(moment: Date): Promise<void> {
    await this.executor
      .delete(unfinishedCheckInFormsTable)
      .where(lte(unfinishedCheckInFormsTable.changedAt, moment));
  }

  private async withoutDetails<T>(write: PromiseLike<T>): Promise<T> {
    try {
      return await write;
    } catch {
      throw new Error(NOT_STORED_MESSAGE);
    }
  }
}
