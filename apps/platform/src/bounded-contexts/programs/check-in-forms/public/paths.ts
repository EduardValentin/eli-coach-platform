import { CLIENT_PORTAL_PATH } from "../../../access/public/paths";

export const CHECK_IN_FORMS_API_PATHS = {
  submissions: "/api/client/check-in-forms",
  attachments: "/api/client/check-in-forms/attachments",
} as const;

export const CLIENT_CHECK_IN_FORM_ROUTE_SEGMENT = "program/check-in-form";

export const CLIENT_CHECK_IN_FORM_PATH = `${CLIENT_PORTAL_PATH}/${CLIENT_CHECK_IN_FORM_ROUTE_SEGMENT}`;

export function checkInFormAttachmentPath(attachmentId: string): string {
  return `${CHECK_IN_FORMS_API_PATHS.attachments}/${encodeURIComponent(attachmentId)}`;
}
