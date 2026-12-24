import { relative } from "@react-router/dev/routes";

import {
  CHECK_IN_FORMS_API_PATHS,
  CLIENT_SENT_CHECK_IN_FORM_ROUTE_SEGMENT,
  COACH_CHECK_IN_FORM_OPENING_API_ROUTE,
  COACH_LATEST_CHECK_IN_FORM_API_ROUTE,
} from "./public/paths";

const { route } = relative(import.meta.dirname);

export const checkInFormsClientRoutes = [
  route(
    CLIENT_SENT_CHECK_IN_FORM_ROUTE_SEGMENT,
    "./ui/client/sent-forms/sent-check-in-form-page.tsx",
  ),
];

export const checkInFormsApiRoutes = [
  route(
    CHECK_IN_FORMS_API_PATHS.submissions.slice(1),
    "./adapters/inbound/http/client/own-check-in-form-submission.ts",
  ),
  route(
    CHECK_IN_FORMS_API_PATHS.unfinished.slice(1),
    "./adapters/inbound/http/client/own-unfinished-check-in-form.ts",
  ),
  route(
    CHECK_IN_FORMS_API_PATHS.attachments.slice(1),
    "./adapters/inbound/http/attachments/check-in-form-attachments.ts",
  ),
  route(
    `${CHECK_IN_FORMS_API_PATHS.attachments.slice(1)}/:attachmentId`,
    "./adapters/inbound/http/attachments/check-in-form-attachment.ts",
  ),
  route(
    COACH_CHECK_IN_FORM_OPENING_API_ROUTE,
    "./adapters/inbound/http/coach/coach-check-in-form-opening.ts",
  ),
  route(
    COACH_LATEST_CHECK_IN_FORM_API_ROUTE,
    "./adapters/inbound/http/coach/coach-latest-check-in-form.ts",
  ),
];
