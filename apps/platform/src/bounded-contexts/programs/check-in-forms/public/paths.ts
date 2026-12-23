import { CLIENT_PORTAL_PATH } from "../../../access/public/paths";

export const CHECK_IN_FORMS_API_PATHS = {
  submissions: "/api/client/check-in-forms",
  attachments: "/api/client/check-in-forms/attachments",
  unfinished: "/api/client/check-in-forms/unfinished",
} as const;

export const CLIENT_CHECK_IN_FORM_ROUTE_SEGMENT = "program/check-in-form";

export const CLIENT_CHECK_IN_FORM_PATH = `${CLIENT_PORTAL_PATH}/${CLIENT_CHECK_IN_FORM_ROUTE_SEGMENT}`;

export const CLIENT_SENT_CHECK_IN_FORMS_ROUTE_SEGMENT =
  "program/check-in-forms";

export const CLIENT_SENT_CHECK_IN_FORMS_PATH = `${CLIENT_PORTAL_PATH}/${CLIENT_SENT_CHECK_IN_FORMS_ROUTE_SEGMENT}`;

export const CLIENT_SENT_CHECK_IN_FORM_ROUTE_SEGMENT = `${CLIENT_SENT_CHECK_IN_FORMS_ROUTE_SEGMENT}/:formId`;

export function sentCheckInFormPath(formId: string): string {
  return `${CLIENT_SENT_CHECK_IN_FORMS_PATH}/${encodeURIComponent(formId)}`;
}

export function checkInFormAttachmentPath(attachmentId: string): string {
  return `${CHECK_IN_FORMS_API_PATHS.attachments}/${encodeURIComponent(attachmentId)}`;
}
