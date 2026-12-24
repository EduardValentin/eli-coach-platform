import type {
  AttachmentIncidentsPort,
  FormIncidentsPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type { FormDueNoticeIncidentsPort } from "~/bounded-contexts/programs/check-in-forms/domain/form-due-notice";
import type { FormReminderIncidentsPort } from "~/bounded-contexts/programs/check-in-forms/domain/form-reminder";
import type { FormSentNoticeIncidentsPort } from "~/bounded-contexts/programs/check-in-forms/domain/form-sent-notice";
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
    FormReminderIncidentsPort,
    FormSentNoticeIncidentsPort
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

  formOpeningNotRecorded({
    error,
    formId,
  }: Parameters<FormIncidentsPort["formOpeningNotRecorded"]>[0]) {
    this.loggerPort.error("Check-in form opening could not be recorded.", {
      eventCategory: "check_in_form_opening_not_recorded",
      errorClass: errorClassOf(error),
      ...errorCodeOf(error),
      formId,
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

  formSentNoticeFailed({
    formId,
    clientId,
    channel,
    reason,
  }: Parameters<FormSentNoticeIncidentsPort["formSentNoticeFailed"]>[0]) {
    this.loggerPort.warn(
      "Telling the coach of a sent check-in form failed on one channel; it is not tried again.",
      {
        formId,
        clientId,
        errorCategory: "check_in_form_sent_notice_failed",
        channel,
        reason,
      },
    );
  }
}
