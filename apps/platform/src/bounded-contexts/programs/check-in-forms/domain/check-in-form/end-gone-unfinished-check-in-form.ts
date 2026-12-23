import type { AttachmentReference } from "./check-in-form-attachment";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { UnfinishedCheckInFormsPort } from "./unfinished-check-in-forms-port";

/**
 * A form whose 30 days have passed is gone with its files, even before the
 * clean-up deletes them, so a change she makes afterwards starts an empty one.
 * Answers the files whose records it removed, to delete once the unit of work commits.
 */
export async function endGoneUnfinishedCheckInForm(ending: {
  clientId: string;
  now: Date;
  unfinishedCheckInFormsPort: Pick<
    UnfinishedCheckInFormsPort,
    "findOf" | "removeOf"
  >;
  checkInFormAttachmentsPort: Pick<
    CheckInFormAttachmentsPort,
    "listUnsentOf" | "removeUnsent"
  >;
}): Promise<AttachmentReference[]> {
  const form = await ending.unfinishedCheckInFormsPort.findOf(ending.clientId);
  if (form === null || !form.isGoneAt(ending.now)) {
    return [];
  }

  await ending.unfinishedCheckInFormsPort.removeOf(ending.clientId);
  const { sendId } = form.toSnapshot();
  const itsFiles = (
    await ending.checkInFormAttachmentsPort.listUnsentOf(ending.clientId)
  ).filter((file) => file.wasAddedUnder(sendId));
  const droppedFiles: AttachmentReference[] = [];
  for (const file of itsFiles) {
    const { id, reference } = file.toSnapshot();
    if (
      (await ending.checkInFormAttachmentsPort.removeUnsent(id)) === "removed"
    ) {
      droppedFiles.push(reference);
    }
  }

  return droppedFiles;
}
