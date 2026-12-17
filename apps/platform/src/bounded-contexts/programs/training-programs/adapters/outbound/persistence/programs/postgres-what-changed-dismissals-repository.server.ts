import { type DatabaseClient } from "~/shared/database";
import { executorOf } from "~/shared/database/index.server";
import type {
  VersionOfProgram,
  WhatChangedDismissal,
  WhatChangedDismissalsPort,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import { and, eq } from "drizzle-orm";

import { whatChangedDismissalsTable } from "~/bounded-contexts/programs/training-programs/adapters/outbound/persistence/schema.server";

export class PostgresWhatChangedDismissalsRepository implements WhatChangedDismissalsPort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  async isDismissed({
    programId,
    versionNumber,
  }: VersionOfProgram): Promise<boolean> {
    const rows = await this.executor
      .select({ programId: whatChangedDismissalsTable.programId })
      .from(whatChangedDismissalsTable)
      .where(
        and(
          eq(whatChangedDismissalsTable.programId, programId),
          eq(whatChangedDismissalsTable.versionNumber, versionNumber),
        ),
      )
      .limit(1);

    return rows.length > 0;
  }

  async record(dismissal: WhatChangedDismissal): Promise<void> {
    await this.executor
      .insert(whatChangedDismissalsTable)
      .values(dismissal)
      .onConflictDoNothing();
  }
}
