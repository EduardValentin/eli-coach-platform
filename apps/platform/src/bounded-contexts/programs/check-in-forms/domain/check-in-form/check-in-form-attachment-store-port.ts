import type { AttachmentReference } from "./check-in-form-attachment";

export type StoredAttachmentBytes = {
  attachmentId: string;
  reference: AttachmentReference;
};

export interface CheckInFormAttachmentStorePort {
  store(
    owner: { clientId: string; attachmentId: string },
    bytes: Uint8Array,
  ): Promise<AttachmentReference>;
  open(reference: AttachmentReference): Promise<Uint8Array | null>;
  exists(reference: AttachmentReference): Promise<boolean>;
  /** Every attachment file stored before the moment, whether a record names it or not. */
  listStoredBefore(moment: Date): Promise<StoredAttachmentBytes[]>;
  delete(reference: AttachmentReference): Promise<void>;
}
