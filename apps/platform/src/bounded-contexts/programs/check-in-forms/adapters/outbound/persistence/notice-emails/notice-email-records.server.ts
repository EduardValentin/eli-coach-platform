import { and, eq, isNull, lte, or, sql } from "drizzle-orm";

import type { DatabaseClient } from "~/shared/database";
import type {
  NoticeEmail,
  NoticeEmailsPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/notice-email";
import { executorOf } from "~/shared/database/index.server";

import type {
  checkInFormDueNoticesTable,
  checkInFormRemindersTable,
} from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/schema.server";

type NoticeEmailTable =
  typeof checkInFormDueNoticesTable | typeof checkInFormRemindersTable;

type NoticeEmailWrites = Omit<NoticeEmailsPort<NoticeEmail>, "listWaiting">;

/** The email columns every notice email table has, and the rules for changing them. */
export class NoticeEmailRecords implements NoticeEmailWrites {
  constructor(
    private readonly database: DatabaseClient,
    private readonly table: NoticeEmailTable,
  ) {}

  private get executor() {
    return executorOf(this.database);
  }

  async claimAttempt({
    id,
    lastAttemptUntil,
    at,
  }: Parameters<NoticeEmailWrites["claimAttempt"]>[0]): Promise<
    "claimed" | "taken"
  > {
    const claimed = await this.executor
      .update(this.table)
      .set({
        emailAttempts: sql`${this.table.emailAttempts} + 1`,
        emailFirstAttemptAt: sql`coalesce(${this.table.emailFirstAttemptAt}, ${at.toISOString()}::timestamptz)`,
        emailLastAttemptAt: at,
      })
      .where(and(eq(this.table.id, id), this.awaitsAttempt(lastAttemptUntil)))
      .returning({ id: this.table.id });

    return claimed.length === 0 ? "taken" : "claimed";
  }

  async recordSent(id: string): Promise<void> {
    await this.executor
      .update(this.table)
      .set({ emailStatus: "sent" })
      .where(eq(this.table.id, id));
  }

  async recordAttemptFailure({
    id,
    failure,
  }: Parameters<NoticeEmailWrites["recordAttemptFailure"]>[0]): Promise<void> {
    await this.executor
      .update(this.table)
      .set({ emailLastFailure: failure })
      .where(this.isWaiting(id));
  }

  async close({
    id,
    status,
  }: Parameters<NoticeEmailWrites["close"]>[0]): Promise<void> {
    await this.executor
      .update(this.table)
      .set({ emailStatus: status })
      .where(this.isWaiting(id));
  }

  awaitsAttempt(lastAttemptUntil: Date) {
    return and(
      eq(this.table.emailStatus, "waiting"),
      or(
        isNull(this.table.emailLastAttemptAt),
        lte(this.table.emailLastAttemptAt, lastAttemptUntil),
      ),
    );
  }

  private isWaiting(id: string) {
    return and(eq(this.table.id, id), eq(this.table.emailStatus, "waiting"));
  }
}
