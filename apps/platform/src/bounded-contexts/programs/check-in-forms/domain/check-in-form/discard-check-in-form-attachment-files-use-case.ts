import type { AttachmentReference } from "./check-in-form-attachment";
import type { CheckInFormAttachmentStorePort } from "./check-in-form-attachment-store-port";

type DiscardCheckInFormAttachmentFilesUseCaseOptions = {
  checkInFormAttachmentStorePort: Pick<
    CheckInFormAttachmentStorePort,
    "delete"
  >;
};

/**
 * Deletes files no committed record points to. A file it cannot delete stays
 * as bytes nobody reaches, so a failure is not passed on.
 */
export class DiscardCheckInFormAttachmentFilesUseCase {
  constructor(
    private readonly options: DiscardCheckInFormAttachmentFilesUseCaseOptions,
  ) {}

  async execute(references: readonly AttachmentReference[]): Promise<void> {
    for (const reference of references) {
      await this.options.checkInFormAttachmentStorePort
        .delete(reference)
        .catch(() => undefined);
    }
  }
}
