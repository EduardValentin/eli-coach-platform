import type { ClockPort } from "../clock-port";
import { CheckInFormAttachment } from "./check-in-form-attachment";
import type {
  CheckInFormAttachmentStorePort,
  StoredAttachmentBytes,
} from "./check-in-form-attachment-store-port";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import { UnfinishedCheckInForm } from "./unfinished-check-in-form";
import type { UnfinishedCheckInFormsPort } from "./unfinished-check-in-forms-port";

type RemoveExpiredAttachmentsUseCaseOptions = {
  checkInFormAttachmentsPort: Pick<
    CheckInFormAttachmentsPort,
    "findById" | "listUnsentStoredUntil" | "removeUnsent"
  >;
  checkInFormAttachmentStorePort: Pick<
    CheckInFormAttachmentStorePort,
    "delete" | "listStoredBefore"
  >;
  unfinishedCheckInFormsPort: Pick<
    UnfinishedCheckInFormsPort,
    "removeChangedUntil"
  >;
  clockPort: ClockPort;
};

/**
 * Removes every unsent attachment that is gone, then every unfinished form
 * whose 30 days have passed. The record goes first, and the
 * bytes only when this run removed it, so a send that tied it meanwhile or a
 * second run at the same time never loses a file. Then it deletes old files no
 * record names, which a failed deletion or a crash left behind.
 */
export class RemoveExpiredAttachmentsUseCase {
  constructor(
    private readonly options: RemoveExpiredAttachmentsUseCaseOptions,
  ) {}

  async execute(): Promise<void> {
    const now = this.options.clockPort.now();
    const failures: unknown[] = [];
    const noteFailure = (error: unknown) => {
      failures.push(error);
    };

    const expired = (
      await this.options.checkInFormAttachmentsPort.listUnsentStoredUntil(
        CheckInFormAttachment.expiryCutoffAt(now),
      )
    ).filter((attachment) => attachment.isGoneAt(now));
    for (const attachment of expired) {
      await this.remove(attachment).catch(noteFailure);
    }

    const oldFiles =
      await this.options.checkInFormAttachmentStorePort.listStoredBefore(
        CheckInFormAttachment.unrecordedFileCutoffAt(now),
      );
    for (const file of oldFiles) {
      await this.deleteUnlessRecorded(file).catch(noteFailure);
    }

    await this.options.unfinishedCheckInFormsPort
      .removeChangedUntil(UnfinishedCheckInForm.expiryCutoffAt(now))
      .catch(noteFailure);

    if (failures.length > 0) {
      throw failures[0];
    }
  }

  private async remove(attachment: CheckInFormAttachment): Promise<void> {
    const { id, reference } = attachment.toSnapshot();
    const removal =
      await this.options.checkInFormAttachmentsPort.removeUnsent(id);

    if (removal === "removed") {
      await this.options.checkInFormAttachmentStorePort.delete(reference);
    }
  }

  private async deleteUnlessRecorded(
    file: StoredAttachmentBytes,
  ): Promise<void> {
    const record = await this.options.checkInFormAttachmentsPort.findById(
      file.attachmentId,
    );

    if (!record?.isStoredAt(file.reference)) {
      await this.options.checkInFormAttachmentStorePort.delete(file.reference);
    }
  }
}
