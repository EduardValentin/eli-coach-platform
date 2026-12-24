import { randomUUID } from "node:crypto";

import { and, asc, eq, isNull } from "drizzle-orm";

import type { DatabaseClient } from "~/shared/database";
import type {
  FormDueNotice,
  FormDueNoticesPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/form-due-notice";
import { executorOf } from "~/shared/database/index.server";

import { checkInFormDueNoticesTable } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/schema.server";
import { NoticeEmailRecords } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/notice-emails/notice-email-records.server";

export class PostgresFormDueNoticesRepository implements FormDueNoticesPort {
  private readonly noticeEmailRecords: NoticeEmailRecords;

  constructor(private readonly database: DatabaseClient) {
    this.noticeEmailRecords = new NoticeEmailRecords(
      database,
      checkInFormDueNoticesTable,
    );
  }

  private get executor() {
    return executorOf(this.database);
  }

  async save(
    notice: Parameters<FormDueNoticesPort["save"]>[0],
  ): Promise<"saved" | "already-saved"> {
    const saved = await this.executor
      .insert(checkInFormDueNoticesTable)
      .values({
        id: randomUUID(),
        clientId: notice.clientId,
        lastFormId: notice.lastFormId,
        noticedAt: notice.noticedAt,
        emailStatus: "waiting",
      })
      .onConflictDoNothing()
      .returning({ id: checkInFormDueNoticesTable.id });

    return saved.length === 0 ? "already-saved" : "saved";
  }

  async findFor({
    clientId,
    lastFormId,
  }: Parameters<FormDueNoticesPort["findFor"]>[0]): Promise<Pick<
    FormDueNotice,
    "id" | "noticedAt"
  > | null> {
    const [notice] = await this.executor
      .select({
        id: checkInFormDueNoticesTable.id,
        noticedAt: checkInFormDueNoticesTable.noticedAt,
      })
      .from(checkInFormDueNoticesTable)
      .where(
        and(
          eq(checkInFormDueNoticesTable.clientId, clientId),
          lastFormId === null
            ? isNull(checkInFormDueNoticesTable.lastFormId)
            : eq(checkInFormDueNoticesTable.lastFormId, lastFormId),
        ),
      );

    return notice ?? null;
  }

  async listWaiting({
    lastAttemptUntil,
  }: Parameters<FormDueNoticesPort["listWaiting"]>[0]): Promise<
    FormDueNotice[]
  > {
    return this.executor
      .select({
        id: checkInFormDueNoticesTable.id,
        clientId: checkInFormDueNoticesTable.clientId,
        lastFormId: checkInFormDueNoticesTable.lastFormId,
        noticedAt: checkInFormDueNoticesTable.noticedAt,
        emailAttempts: checkInFormDueNoticesTable.emailAttempts,
        emailFirstAttemptAt: checkInFormDueNoticesTable.emailFirstAttemptAt,
      })
      .from(checkInFormDueNoticesTable)
      .where(this.noticeEmailRecords.awaitsAttempt(lastAttemptUntil))
      .orderBy(
        asc(checkInFormDueNoticesTable.noticedAt),
        asc(checkInFormDueNoticesTable.id),
      );
  }

  claimAttempt(
    claim: Parameters<FormDueNoticesPort["claimAttempt"]>[0],
  ): Promise<"claimed" | "taken"> {
    return this.noticeEmailRecords.claimAttempt(claim);
  }

  recordSent(id: string): Promise<void> {
    return this.noticeEmailRecords.recordSent(id);
  }

  recordAttemptFailure(
    outcome: Parameters<FormDueNoticesPort["recordAttemptFailure"]>[0],
  ): Promise<void> {
    return this.noticeEmailRecords.recordAttemptFailure(outcome);
  }

  close(outcome: Parameters<FormDueNoticesPort["close"]>[0]): Promise<void> {
    return this.noticeEmailRecords.close(outcome);
  }
}
