import { CLIENT_PORTAL_PATH } from "../../../access/public/paths";
import {
  COACH_CLIENTS_ROUTE_SEGMENT,
  coachClientPath,
} from "../../../clients/public/paths";

const COACH_CHECK_IN_FORMS_SEGMENT = "check-in-forms";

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

export const COACH_CHECK_IN_FORM_ROUTE_SEGMENT = `${COACH_CLIENTS_ROUTE_SEGMENT}/:clientId/${COACH_CHECK_IN_FORMS_SEGMENT}/:formId`;

export function coachCheckInFormPath(form: {
  clientId: string;
  formId: string;
}): string {
  return `${coachClientPath(form.clientId)}/${COACH_CHECK_IN_FORMS_SEGMENT}/${encodeURIComponent(form.formId)}`;
}

export const COACH_CHECK_IN_FORM_OPENING_API_ROUTE = `api/coach/clients/:clientId/${COACH_CHECK_IN_FORMS_SEGMENT}/:formId/opening`;

export function coachCheckInFormOpeningPath(form: {
  clientId: string;
  formId: string;
}): string {
  return `/api/coach/clients/${encodeURIComponent(form.clientId)}/${COACH_CHECK_IN_FORMS_SEGMENT}/${encodeURIComponent(form.formId)}/opening`;
}

const COACH_CHECK_IN_FORM_OPENING_PATH = new RegExp(
  `/${COACH_CHECK_IN_FORM_OPENING_API_ROUTE.replace(/:\w+/g, "[^/]+")}$`,
);

/** Whether an address is where a form's opening is recorded, wherever the app is served from. */
export function isCoachCheckInFormOpeningPath(pathname: string): boolean {
  return COACH_CHECK_IN_FORM_OPENING_PATH.test(pathname);
}

export const COACH_LATEST_CHECK_IN_FORM_API_ROUTE = `api/coach/clients/:clientId/${COACH_CHECK_IN_FORMS_SEGMENT}/latest`;

export function coachLatestCheckInFormPath(clientId: string): string {
  return `/api/coach/clients/${encodeURIComponent(clientId)}/${COACH_CHECK_IN_FORMS_SEGMENT}/latest`;
}

export function checkInFormAttachmentPath(attachmentId: string): string {
  return `${CHECK_IN_FORMS_API_PATHS.attachments}/${encodeURIComponent(attachmentId)}`;
}
