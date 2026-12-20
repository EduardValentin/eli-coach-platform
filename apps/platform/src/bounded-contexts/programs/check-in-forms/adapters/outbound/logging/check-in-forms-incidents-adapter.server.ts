import type { AttachmentIncidentsPort } from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type { LoggerPort } from "~/shared/logging/logger-port.server";

export class CheckInFormsIncidentsAdapter implements AttachmentIncidentsPort {
  constructor(private readonly loggerPort: LoggerPort) {}

  attachmentAccessRefused({
    attachmentId,
    requesterRole,
  }: Parameters<AttachmentIncidentsPort["attachmentAccessRefused"]>[0]) {
    this.loggerPort.warn("Check-in form attachment access refused.", {
      eventCategory: "check_in_form_attachment_access_refused",
      attachmentId,
      requesterRole,
    });
  }
}
