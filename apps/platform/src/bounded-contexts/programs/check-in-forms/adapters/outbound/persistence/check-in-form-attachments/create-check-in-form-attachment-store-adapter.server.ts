import type { CheckInFormAttachmentStorePort } from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import {
  createClientMediaStore,
  type ClientMediaStoreConfig,
} from "~/shared/private-files/client-media-stores.server";
import { isStorageKeySegment } from "~/shared/private-files/storage-key-segment.server";

const CHECK_IN_FORMS_FOLDER = "check-in-forms";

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
  return createClientMediaStore(config, checkInFormAttachmentStorageKey);
}
