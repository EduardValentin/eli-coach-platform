import { randomUUID } from "node:crypto";

import { asc, eq } from "drizzle-orm";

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
import { NoticeEmailRecords } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/notice-emails/notice-email-records.server";

export class PostgresFormRemindersRepository implements FormRemindersPort {
  private readonly noticeEmailRecords: NoticeEmailRecords;

  constructor(private readonly database: DatabaseClient) {
    this.noticeEmailRecords = new NoticeEmailRecords(
      database,
      checkInFormRemindersTable,
    );
  }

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
      .where(this.noticeEmailRecords.awaitsAttempt(lastAttemptUntil))
      .orderBy(
        asc(checkInFormRemindersTable.remindedAt),
        asc(checkInFormRemindersTable.id),
      );
  }

  claimAttempt(
    claim: Parameters<FormRemindersPort["claimAttempt"]>[0],
  ): Promise<"claimed" | "taken"> {
    return this.noticeEmailRecords.claimAttempt(claim);
  }

  recordSent(id: string): Promise<void> {
    return this.noticeEmailRecords.recordSent(id);
  }

  recordAttemptFailure(
    outcome: Parameters<FormRemindersPort["recordAttemptFailure"]>[0],
  ): Promise<void> {
    return this.noticeEmailRecords.recordAttemptFailure(outcome);
  }

  close(outcome: Parameters<FormRemindersPort["close"]>[0]): Promise<void> {
    return this.noticeEmailRecords.close(outcome);
  }
}
