import type {
  AttachmentIncidentsPort,
  FormIncidentsPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type { LoggerPort } from "~/shared/logging/logger-port.server";

export class CheckInFormsIncidentsAdapter
  implements AttachmentIncidentsPort, FormIncidentsPort
{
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

  formAccessRefused({
    formId,
    requesterRole,
  }: Parameters<FormIncidentsPort["formAccessRefused"]>[0]) {
    this.loggerPort.warn("Check-in form access refused.", {
      eventCategory: "check_in_form_access_refused",
      formId,
      requesterRole,
    });
  }

  formOpeningNotRecorded({
    formId,
  }: Parameters<FormIncidentsPort["formOpeningNotRecorded"]>[0]) {
    this.loggerPort.error("Check-in form opening could not be recorded.", {
      eventCategory: "check_in_form_opening_not_recorded",
      formId,
    });
  }
}
