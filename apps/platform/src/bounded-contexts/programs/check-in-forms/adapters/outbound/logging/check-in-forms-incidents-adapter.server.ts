import type {
  AttachmentIncidentsPort,
  FormIncidentsPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type { FormDueNoticeIncidentsPort } from "~/bounded-contexts/programs/check-in-forms/domain/form-due-notice";
import {
  errorClassOf,
  errorCodeOf,
} from "~/shared/logging/error-fields.server";
import type { LoggerPort } from "~/shared/logging/logger-port.server";

export class CheckInFormsIncidentsAdapter
  implements
    AttachmentIncidentsPort,
    FormIncidentsPort,
    FormDueNoticeIncidentsPort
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

  noticeNotSaved({
    clientId,
    cause,
  }: Parameters<FormDueNoticeIncidentsPort["noticeNotSaved"]>[0]) {
    this.loggerPort.error(
      "A check-in form's due notice could not be saved; the next check tries again.",
      {
        clientId,
        errorCategory: "check_in_form_due_notice_not_saved",
        errorClass: errorClassOf(cause),
        ...errorCodeOf(cause),
      },
    );
  }
}
