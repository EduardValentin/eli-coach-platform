import { randomUUID } from "node:crypto";

import { and, asc, eq, isNull, lte, or, sql } from "drizzle-orm";

import type { DatabaseClient } from "~/shared/database";
import type {
  FormReminder,
  FormRemindersPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/form-reminder";
import { executorOf } from "~/shared/database/index.server";

import {
  checkInFormDueNoticesTable,
  checkInFormRemindersTable,
} from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/schema.server";

export class PostgresFormRemindersRepository implements FormRemindersPort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  async save(
    reminder: Parameters<FormRemindersPort["save"]>[0],
  ): Promise<"saved" | "already-saved"> {
    const saved = await this.executor
      .insert(checkInFormRemindersTable)
      .values({
        id: randomUUID(),
        noticeId: reminder.noticeId,
        remindedAt: reminder.remindedAt,
        emailStatus: "waiting",
      })
      .onConflictDoNothing({ target: checkInFormRemindersTable.noticeId })
      .returning({ id: checkInFormRemindersTable.id });

    return saved.length === 0 ? "already-saved" : "saved";
  }

  async listWaiting({
    lastAttemptUntil,
  }: Parameters<FormRemindersPort["listWaiting"]>[0]): Promise<FormReminder[]> {
    return this.executor
      .select({
        id: checkInFormRemindersTable.id,
        noticeId: checkInFormRemindersTable.noticeId,
        clientId: checkInFormDueNoticesTable.clientId,
        lastFormId: checkInFormDueNoticesTable.lastFormId,
        remindedAt: checkInFormRemindersTable.remindedAt,
        emailAttempts: checkInFormRemindersTable.emailAttempts,
        emailFirstAttemptAt: checkInFormRemindersTable.emailFirstAttemptAt,
      })
      .from(checkInFormRemindersTable)
      .innerJoin(
        checkInFormDueNoticesTable,
        eq(checkInFormDueNoticesTable.id, checkInFormRemindersTable.noticeId),
      )
      .where(this.awaitsAttempt(lastAttemptUntil))
      .orderBy(
        asc(checkInFormRemindersTable.remindedAt),
        asc(checkInFormRemindersTable.id),
      );
  }

  async claimAttempt({
    id,
    lastAttemptUntil,
    at,
  }: Parameters<FormRemindersPort["claimAttempt"]>[0]): Promise<
    "claimed" | "taken"
  > {
    const claimed = await this.executor
      .update(checkInFormRemindersTable)
      .set({
        emailAttempts: sql`${checkInFormRemindersTable.emailAttempts} + 1`,
        emailFirstAttemptAt: sql`coalesce(${checkInFormRemindersTable.emailFirstAttemptAt}, ${at.toISOString()}::timestamptz)`,
        emailLastAttemptAt: at,
      })
      .where(
        and(
          eq(checkInFormRemindersTable.id, id),
          this.awaitsAttempt(lastAttemptUntil),
        ),
      )
      .returning({ id: checkInFormRemindersTable.id });

    return claimed.length === 0 ? "taken" : "claimed";
  }

  async recordSent(id: string): Promise<void> {
    await this.executor
      .update(checkInFormRemindersTable)
      .set({ emailStatus: "sent" })
      .where(eq(checkInFormRemindersTable.id, id));
  }

  async recordAttemptFailure({
    id,
    failure,
  }: Parameters<FormRemindersPort["recordAttemptFailure"]>[0]): Promise<void> {
    await this.executor
      .update(checkInFormRemindersTable)
      .set({ emailLastFailure: failure })
      .where(this.isWaiting(id));
  }

  async close({
    id,
    status,
  }: Parameters<FormRemindersPort["close"]>[0]): Promise<void> {
    await this.executor
      .update(checkInFormRemindersTable)
      .set({ emailStatus: status })
      .where(this.isWaiting(id));
  }

  private awaitsAttempt(lastAttemptUntil: Date) {
    return and(
      eq(checkInFormRemindersTable.emailStatus, "waiting"),
      or(
        isNull(checkInFormRemindersTable.emailLastAttemptAt),
        lte(checkInFormRemindersTable.emailLastAttemptAt, lastAttemptUntil),
      ),
    );
  }

  private isWaiting(id: string) {
    return and(
      eq(checkInFormRemindersTable.id, id),
      eq(checkInFormRemindersTable.emailStatus, "waiting"),
    );
  }
}
