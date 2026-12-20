import type { CheckInFormAttachmentStorePort } from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import {
  createClientMediaStore,
  type ClientMediaStoreConfig,
} from "~/shared/private-files/client-media-stores.server";
import { isStorageKeySegment } from "~/shared/private-files/storage-key-segment.server";

const CHECK_IN_FORMS_FOLDER = "check-in-forms";
const ATTACHMENT_FILE = /^[^/]+\/check-in-forms\/([A-Za-z0-9_-]+)\.bin$/;

export function checkInFormAttachmentStorageKey(owner: {
  clientId: string;
  attachmentId: string;
}): string {
  if (![owner.clientId, owner.attachmentId].every(isStorageKeySegment)) {
    throw new Error("Invalid check-in form attachment owner.");
  }

  return `${owner.clientId}/${CHECK_IN_FORMS_FOLDER}/${owner.attachmentId}.bin`;
}

export function createCheckInFormAttachmentStoreAdapter(
  config: ClientMediaStoreConfig,
): CheckInFormAttachmentStorePort {
  const store = createClientMediaStore(config, checkInFormAttachmentStorageKey);

  return {
    store: (owner, bytes) => store.store(owner, bytes),
    open: (reference) => store.open(reference),
    exists: (reference) => store.exists(reference),
    delete: (reference) => store.delete(reference),
    listStoredBefore: async (moment) => {
      const references = await store.listStoredBefore({
        folder: CHECK_IN_FORMS_FOLDER,
        moment,
      });

      return references.flatMap((reference) => {
        const attachmentId = ATTACHMENT_FILE.exec(reference.storageKey)?.[1];

        return attachmentId ? [{ attachmentId, reference }] : [];
      });
    },
  };
}
