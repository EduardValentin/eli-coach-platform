import type { DatabaseClient } from "~/shared/database";
import type {
  CheckInForm,
  CheckInFormsPort,
  SentForm,
  SentFormMoment,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import { executorOf } from "~/shared/database/index.server";
import { desc, eq, sql } from "drizzle-orm";

import { checkInFormsTable } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/schema.server";

const CLIENT_SENDS_LOCK_PREFIX = "check-in-form-send:";

export class PostgresCheckInFormsRepository implements CheckInFormsPort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  listSent(clientId: string): Promise<SentForm[]> {
    return this.executor
      .select({
        sendId: checkInFormsTable.sendId,
        weeklyCallId: checkInFormsTable.weeklyCallId,
        planWeek: checkInFormsTable.planWeek,
      })
      .from(checkInFormsTable)
      .where(eq(checkInFormsTable.clientId, clientId));
  }

  async listSentLocked(clientId: string): Promise<SentForm[]> {
    await this.executor.execute(
      sql`select pg_advisory_xact_lock(hashtext(${CLIENT_SENDS_LOCK_PREFIX + clientId}))`,
    );

    return this.listSent(clientId);
  }

  listSentMomentsOf(clientId: string): Promise<SentFormMoment[]> {
    return this.executor
      .select({
        id: checkInFormsTable.id,
        sentAt: checkInFormsTable.sentAt,
      })
      .from(checkInFormsTable)
      .where(eq(checkInFormsTable.clientId, clientId))
      .orderBy(desc(checkInFormsTable.sentAt), desc(checkInFormsTable.id));
  }

  async add(checkInForm: CheckInForm): Promise<void> {
    const { answers, ...form } = checkInForm.toSnapshot();

    try {
      await this.executor
        .insert(checkInFormsTable)
        .values({ ...form, ...answers });
    } catch {
      throw new Error("The check-in form could not be stored.");
    }
  }
}
