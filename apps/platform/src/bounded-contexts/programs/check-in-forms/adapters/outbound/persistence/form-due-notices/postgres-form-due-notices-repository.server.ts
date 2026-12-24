import { randomUUID } from "node:crypto";

import { and, asc, eq, isNull, lte, or, sql } from "drizzle-orm";

import type { DatabaseClient } from "~/shared/database";
import type {
  FormDueNotice,
  FormDueNoticesPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/form-due-notice";
import { executorOf } from "~/shared/database/index.server";

import { checkInFormDueNoticesTable } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/schema.server";

export class PostgresFormDueNoticesRepository implements FormDueNoticesPort {
  constructor(private readonly database: DatabaseClient) {}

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
      .where(this.awaitsAttempt(lastAttemptUntil))
      .orderBy(
        asc(checkInFormDueNoticesTable.noticedAt),
        asc(checkInFormDueNoticesTable.id),
      );
  }

  async claimAttempt({
    id,
    lastAttemptUntil,
    at,
  }: Parameters<FormDueNoticesPort["claimAttempt"]>[0]): Promise<
    "claimed" | "taken"
  > {
    const claimed = await this.executor
      .update(checkInFormDueNoticesTable)
      .set({
        emailAttempts: sql`${checkInFormDueNoticesTable.emailAttempts} + 1`,
        emailFirstAttemptAt: sql`coalesce(${checkInFormDueNoticesTable.emailFirstAttemptAt}, ${at.toISOString()}::timestamptz)`,
        emailLastAttemptAt: at,
      })
      .where(
        and(
          eq(checkInFormDueNoticesTable.id, id),
          this.awaitsAttempt(lastAttemptUntil),
        ),
      )
      .returning({ id: checkInFormDueNoticesTable.id });

    return claimed.length === 0 ? "taken" : "claimed";
  }

  async recordSent(id: string): Promise<void> {
    await this.executor
      .update(checkInFormDueNoticesTable)
      .set({ emailStatus: "sent" })
      .where(eq(checkInFormDueNoticesTable.id, id));
  }

  async recordAttemptFailure({
    id,
    failure,
  }: Parameters<FormDueNoticesPort["recordAttemptFailure"]>[0]): Promise<void> {
    await this.executor
      .update(checkInFormDueNoticesTable)
      .set({ emailLastFailure: failure })
      .where(this.isWaiting(id));
  }

  async close({
    id,
    status,
  }: Parameters<FormDueNoticesPort["close"]>[0]): Promise<void> {
    await this.executor
      .update(checkInFormDueNoticesTable)
      .set({ emailStatus: status })
      .where(this.isWaiting(id));
  }

  private awaitsAttempt(lastAttemptUntil: Date) {
    return and(
      eq(checkInFormDueNoticesTable.emailStatus, "waiting"),
      or(
        isNull(checkInFormDueNoticesTable.emailLastAttemptAt),
        lte(checkInFormDueNoticesTable.emailLastAttemptAt, lastAttemptUntil),
      ),
    );
  }

  private isWaiting(id: string) {
    return and(
      eq(checkInFormDueNoticesTable.id, id),
      eq(checkInFormDueNoticesTable.emailStatus, "waiting"),
    );
  }
}
