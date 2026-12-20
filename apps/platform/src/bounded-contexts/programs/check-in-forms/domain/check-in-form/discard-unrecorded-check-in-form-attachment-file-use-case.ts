import type { AttachmentReference } from "./check-in-form-attachment";
import type { CheckInFormAttachmentStorePort } from "./check-in-form-attachment-store-port";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";

type DiscardUnrecordedCheckInFormAttachmentFileUseCaseOptions = {
  checkInFormAttachmentsPort: Pick<CheckInFormAttachmentsPort, "findById">;
  checkInFormAttachmentStorePort: Pick<
    CheckInFormAttachmentStorePort,
    "delete"
  >;
};

/**
 * Deletes a stored file after its unit of work failed, unless the record was
 * committed after all. When that cannot be told, the file stays for the
 * clean-up, which deletes it once it is old and still no record names it.
 */
export class DiscardUnrecordedCheckInFormAttachmentFileUseCase {
  constructor(
    private readonly options: DiscardUnrecordedCheckInFormAttachmentFileUseCaseOptions,
  ) {}

  async execute(file: {
    id: string;
    reference: AttachmentReference;
  }): Promise<void> {
    const recorded = await this.options.checkInFormAttachmentsPort
      .findById(file.id)
      .then(
        (record) => record?.isStoredAt(file.reference) === true,
        () => null,
      );

    if (recorded === false) {
      await this.options.checkInFormAttachmentStorePort
        .delete(file.reference)
        .catch(() => undefined);
    }
  }
}
