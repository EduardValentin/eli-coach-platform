import type { ClockPort } from "../clock-port";
import { CheckInFormAttachment } from "./check-in-form-attachment";
import type { CheckInFormAttachmentStorePort } from "./check-in-form-attachment-store-port";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";

type RemoveExpiredAttachmentsUseCaseOptions = {
  checkInFormAttachmentsPort: Pick<
    CheckInFormAttachmentsPort,
    "listUnsentStoredUntil" | "removeUnsent"
  >;
  checkInFormAttachmentStorePort: Pick<
    CheckInFormAttachmentStorePort,
    "delete"
  >;
  clockPort: ClockPort;
};

/**
 * Removes every unsent attachment that is gone. The record goes first, and the
 * bytes only when this run removed it, so a send that tied it meanwhile or a
 * second run at the same time never loses or double-deletes a file.
 */
export class RemoveExpiredAttachmentsUseCase {
  constructor(
    private readonly options: RemoveExpiredAttachmentsUseCaseOptions,
  ) {}

  async execute(): Promise<void> {
    const expired =
      await this.options.checkInFormAttachmentsPort.listUnsentStoredUntil(
        CheckInFormAttachment.lastStoredAtGoneAt(this.options.clockPort.now()),
      );
    const failures: unknown[] = [];

    for (const attachment of expired) {
      await this.remove(attachment).catch((error: unknown) => {
        failures.push(error);
      });
    }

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
}
