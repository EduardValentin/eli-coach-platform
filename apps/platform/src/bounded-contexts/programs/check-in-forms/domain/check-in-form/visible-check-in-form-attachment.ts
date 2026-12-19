import type { AttachmentIncidentsPort } from "./attachment-incidents-port";
import type { CheckInFormAttachment } from "./check-in-form-attachment";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";

type Seeing = {
  attachmentId: string;
  requesterRole: "CLIENT" | "COACH";
  clientId: string | null;
  now: Date;
};

type VisibleCheckInFormAttachmentOptions = {
  checkInFormAttachmentsPort: Pick<CheckInFormAttachmentsPort, "findById">;
  attachmentIncidentsPort: AttachmentIncidentsPort;
};

/**
 * The attachment when its owner asks for it while it still exists. A missing
 * or gone one is nothing; one asked for by anybody else is a refused access.
 */
export async function visibleCheckInFormAttachment(
  seeing: Seeing,
  options: VisibleCheckInFormAttachmentOptions,
): Promise<CheckInFormAttachment | null> {
  const attachment = await options.checkInFormAttachmentsPort.findById(
    seeing.attachmentId,
  );
  if (attachment === null || attachment.isGoneAt(seeing.now)) {
    return null;
  }

  if (seeing.clientId === null || !attachment.isOwnedBy(seeing.clientId)) {
    options.attachmentIncidentsPort.attachmentAccessRefused({
      requesterRole: seeing.requesterRole,
      attachmentId: seeing.attachmentId,
    });

    return null;
  }

  return attachment;
}
