import type {
  AttachmentIncidentsPort,
  FormIncidentsPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type { FormDueNoticeIncidentsPort } from "~/bounded-contexts/programs/check-in-forms/domain/form-due-notice";
import type { FormReminderIncidentsPort } from "~/bounded-contexts/programs/check-in-forms/domain/form-reminder";
import type { NoticeEmailIncidentsPort } from "~/bounded-contexts/programs/check-in-forms/domain/notice-email";
import {
  errorClassOf,
  errorCodeOf,
} from "~/shared/logging/error-fields.server";
import type { LoggerPort } from "~/shared/logging/logger-port.server";

export class CheckInFormsIncidentsAdapter
  implements
    AttachmentIncidentsPort,
    FormIncidentsPort,
    FormDueNoticeIncidentsPort,
    FormReminderIncidentsPort
{
  readonly formDueEmailIncidents: NoticeEmailIncidentsPort = {
    emailAttemptFailed: ({ clientId, id, failure, cause }) => {
      this.loggerPort.warn(
        "An attempt to email a check-in form's due notice failed; a later check tries again.",
        {
          clientId,
          noticeId: id,
          errorCategory: "check_in_form_due_email_attempt_failed",
          failure,
          ...this.causeFieldsOf(cause),
        },
      );
    },
    emailGivenUp: ({ clientId, id, attempts }) => {
      this.loggerPort.error(
        "A check-in form's due email was given up; she has only the bell notification.",
        {
          clientId,
          noticeId: id,
          errorCategory: "check_in_form_due_email_given_up",
          attempts,
        },
      );
    },
  };

  readonly reminderEmailIncidents: NoticeEmailIncidentsPort = {
    emailAttemptFailed: ({ clientId, id, failure, cause }) => {
      this.loggerPort.warn(
        "An attempt to email a check-in form's reminder failed; a later check tries again.",
        {
          clientId,
          reminderId: id,
          errorCategory: "check_in_form_reminder_email_attempt_failed",
          failure,
          ...this.causeFieldsOf(cause),
        },
      );
    },
    emailGivenUp: ({ clientId, id, attempts }) => {
      this.loggerPort.error(
        "A check-in form's reminder email was given up; she has only the bell notification.",
        {
          clientId,
          reminderId: id,
          errorCategory: "check_in_form_reminder_email_given_up",
          attempts,
        },
      );
    },
  };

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

  reminderNotSaved({
    clientId,
    cause,
  }: Parameters<FormReminderIncidentsPort["reminderNotSaved"]>[0]) {
    this.loggerPort.error(
      "A check-in form's reminder could not be saved; the next check tries again.",
      {
        clientId,
        errorCategory: "check_in_form_reminder_not_saved",
        errorClass: errorClassOf(cause),
        ...errorCodeOf(cause),
      },
    );
  }

  private causeFieldsOf(cause: unknown) {
    return cause === undefined
      ? {}
      : { errorClass: errorClassOf(cause), ...errorCodeOf(cause) };
  }
}
