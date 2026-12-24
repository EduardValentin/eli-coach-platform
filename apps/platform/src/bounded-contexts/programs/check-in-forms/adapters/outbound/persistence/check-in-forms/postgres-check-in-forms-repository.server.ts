import type { DatabaseClient } from "~/shared/database";
import {
  CheckInForm,
  type CheckInFormsPort,
  type SentForm,
  type SentFormForCoach,
  type SentFormMoment,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import { executorOf } from "~/shared/database/index.server";
import { and, desc, eq, isNull, sql } from "drizzle-orm";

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
        id: checkInFormsTable.id,
        sendId: checkInFormsTable.sendId,
        weeklyCallId: checkInFormsTable.weeklyCallId,
        planWeek: checkInFormsTable.planWeek,
        sentAt: checkInFormsTable.sentAt,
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

  listSentForCoach(clientId: string): Promise<SentFormForCoach[]> {
    return this.executor
      .select({
        id: checkInFormsTable.id,
        sentAt: checkInFormsTable.sentAt,
        coachOpenedAt: checkInFormsTable.coachOpenedAt,
        pain: checkInFormsTable.pain,
      })
      .from(checkInFormsTable)
      .where(eq(checkInFormsTable.clientId, clientId))
      .orderBy(desc(checkInFormsTable.sentAt), desc(checkInFormsTable.id));
  }

  async findById(formId: string): Promise<CheckInForm | null> {
    const rows = await this.executor
      .select()
      .from(checkInFormsTable)
      .where(eq(checkInFormsTable.id, formId));

    return rows.length === 0 ? null : this.checkInFormOf(rows[0]);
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

  async recordCoachOpening(opening: {
    formId: string;
    at: Date;
  }): Promise<void> {
    await this.executor
      .update(checkInFormsTable)
      .set({ coachOpenedAt: opening.at })
      .where(
        and(
          eq(checkInFormsTable.id, opening.formId),
          isNull(checkInFormsTable.coachOpenedAt),
        ),
      );
  }

  private checkInFormOf(
    row: typeof checkInFormsTable.$inferSelect,
  ): CheckInForm {
    const {
      id,
      clientId,
      programId,
      sendId,
      sentAt,
      planWeek,
      weeklyCallId,
      coachOpenedAt: _coachOpenedAt,
      ...answers
    } = row;

    return CheckInForm.reconstitute({
      id,
      clientId,
      programId,
      sendId,
      sentAt,
      planWeek,
      weeklyCallId,
      answers,
    });
  }
}
