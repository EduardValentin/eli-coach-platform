import type { AttachmentReference } from "./check-in-form-attachment";

export interface CheckInFormAttachmentStorePort {
  store(
    owner: { clientId: string; attachmentId: string },
    bytes: Uint8Array,
  ): Promise<AttachmentReference>;
  open(reference: AttachmentReference): Promise<Uint8Array | null>;
  delete(reference: AttachmentReference): Promise<void>;
}
