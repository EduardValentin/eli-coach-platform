import { relative } from "@react-router/dev/routes";

import {
  WAITLIST_API_PATH,
  WAITLIST_CONFIRMATION_API_PATHS,
} from "./public/paths";

const { route } = relative(import.meta.dirname);

export const waitlistApiRoutes = [
  route(WAITLIST_API_PATH.slice(1), "./adapters/inbound/http/waitlist.ts"),
  route(
    WAITLIST_CONFIRMATION_API_PATHS.resolution.slice(1),
    "./adapters/inbound/http/waitlist-confirmation-resolution.ts",
  ),
  route(
    WAITLIST_CONFIRMATION_API_PATHS.confirmation.slice(1),
    "./adapters/inbound/http/waitlist-confirmation.ts",
  ),
];
