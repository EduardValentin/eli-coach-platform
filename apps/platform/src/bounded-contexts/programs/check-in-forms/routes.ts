import { relative } from "@react-router/dev/routes";

import { CHECK_IN_FORMS_API_PATHS } from "./public/paths";

const { route } = relative(import.meta.dirname);

export const checkInFormsApiRoutes = [
  route(
    CHECK_IN_FORMS_API_PATHS.submissions.slice(1),
    "./adapters/inbound/http/client/own-check-in-form-submission.ts",
  ),
  route(
    CHECK_IN_FORMS_API_PATHS.attachments.slice(1),
    "./adapters/inbound/http/attachments/check-in-form-attachments.ts",
  ),
  route(
    `${CHECK_IN_FORMS_API_PATHS.attachments.slice(1)}/:attachmentId`,
    "./adapters/inbound/http/attachments/check-in-form-attachment.ts",
  ),
];
