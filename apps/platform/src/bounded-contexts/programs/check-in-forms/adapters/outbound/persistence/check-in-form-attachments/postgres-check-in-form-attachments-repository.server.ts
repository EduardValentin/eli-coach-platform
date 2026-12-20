import type { DatabaseClient } from "~/shared/database";
import {
  CheckInFormAttachment,
  type CheckInFormAttachmentsPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import { executorOf } from "~/shared/database/index.server";
import { and, asc, eq, isNull, lte } from "drizzle-orm";

import { checkInFormAttachmentsTable } from "~/bounded-contexts/programs/check-in-forms/adapters/outbound/persistence/schema.server";

type AttachmentRow = typeof checkInFormAttachmentsTable.$inferSelect;

// A failed query's error carries its parameters and the failing row, file name included.
const NOT_STORED_MESSAGE = "The check-in form attachment could not be stored.";

export class PostgresCheckInFormAttachmentsRepository implements CheckInFormAttachmentsPort {
  constructor(private readonly database: DatabaseClient) {}

  private get executor() {
    return executorOf(this.database);
  }

  async add(attachment: CheckInFormAttachment): Promise<void> {
    const { reference, ...attachmentFields } = attachment.toSnapshot();

    await this.withoutDetails(
      this.executor
        .insert(checkInFormAttachmentsTable)
        .values({ ...attachmentFields, ...reference }),
    );
  }

  async findById(attachmentId: string): Promise<CheckInFormAttachment | null> {
    const rows = await this.executor
      .select()
      .from(checkInFormAttachmentsTable)
      .where(eq(checkInFormAttachmentsTable.id, attachmentId));

    return rows.length === 0 ? null : attachmentOf(rows[0]);
  }

  async listUnsentOf(clientId: string): Promise<CheckInFormAttachment[]> {
    const rows = await this.executor
      .select()
      .from(checkInFormAttachmentsTable)
      .where(
        and(
          eq(checkInFormAttachmentsTable.clientId, clientId),
          isNull(checkInFormAttachmentsTable.formId),
        ),
      )
      .orderBy(
        asc(checkInFormAttachmentsTable.storedAt),
        asc(checkInFormAttachmentsTable.id),
      );

    return rows.map(attachmentOf);
  }

  async listOfForm(formId: string): Promise<CheckInFormAttachment[]> {
    const rows = await this.executor
      .select()
      .from(checkInFormAttachmentsTable)
      .where(eq(checkInFormAttachmentsTable.formId, formId))
      .orderBy(asc(checkInFormAttachmentsTable.position));

    return rows.map(attachmentOf);
  }

  async listUnsentStoredUntil(moment: Date): Promise<CheckInFormAttachment[]> {
    const rows = await this.executor
      .select()
      .from(checkInFormAttachmentsTable)
      .where(
        and(
          isNull(checkInFormAttachmentsTable.formId),
          lte(checkInFormAttachmentsTable.storedAt, moment),
        ),
      );

    return rows.map(attachmentOf);
  }

  async tie(tying: {
    formId: string;
    attachmentIds: readonly string[];
  }): Promise<number> {
    let tied = 0;
    for (const [position, attachmentId] of tying.attachmentIds.entries()) {
      const rows = await this.withoutDetails(
        this.executor
          .update(checkInFormAttachmentsTable)
          .set({ formId: tying.formId, position })
          .where(
            and(
              eq(checkInFormAttachmentsTable.id, attachmentId),
              isNull(checkInFormAttachmentsTable.formId),
            ),
          )
          .returning({ id: checkInFormAttachmentsTable.id }),
      );
      tied += rows.length;
    }

    return tied;
  }

  async removeUnsent(attachmentId: string): Promise<"removed" | "missing"> {
    const rows = await this.withoutDetails(
      this.executor
        .delete(checkInFormAttachmentsTable)
        .where(
          and(
            eq(checkInFormAttachmentsTable.id, attachmentId),
            isNull(checkInFormAttachmentsTable.formId),
          ),
        )
        .returning({ id: checkInFormAttachmentsTable.id }),
    );

    return rows.length === 1 ? "removed" : "missing";
  }

  private async withoutDetails<T>(write: PromiseLike<T>): Promise<T> {
    try {
      return await write;
    } catch {
      throw new Error(NOT_STORED_MESSAGE);
    }
  }
}

function attachmentOf(row: AttachmentRow): CheckInFormAttachment {
  const { storageKey, keyId, ...attachmentFields } = row;

  return CheckInFormAttachment.reconstitute({
    ...attachmentFields,
    reference: { storageKey, keyId },
  });
}
