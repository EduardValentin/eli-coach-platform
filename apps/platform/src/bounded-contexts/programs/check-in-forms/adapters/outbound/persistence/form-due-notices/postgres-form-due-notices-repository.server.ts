import { randomUUID } from "node:crypto";

import type { DatabaseClient } from "~/shared/database";
import type { FormDueNoticesPort } from "~/bounded-contexts/programs/check-in-forms/domain/form-due-notice";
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
}
