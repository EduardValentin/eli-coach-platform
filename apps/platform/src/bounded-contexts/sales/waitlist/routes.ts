import { relative } from "@react-router/dev/routes";

import {
  WAITLIST_API_PATH,
  WAITLIST_CONFIRMATION_API_PATHS,
} from "./public/paths";

const { route } = relative(import.meta.dirname);

const WAITLIST_CONFIRMATION_ROUTE =
  "./adapters/inbound/http/waitlist-confirmation.ts";

export const waitlistApiRoutes = [
  route(WAITLIST_API_PATH.slice(1), "./adapters/inbound/http/waitlist.ts"),
  route(
    WAITLIST_CONFIRMATION_API_PATHS.resolution.slice(1),
    WAITLIST_CONFIRMATION_ROUTE,
    { id: "bounded-contexts/sales/waitlist/confirmation-resolution" },
  ),
  route(
    WAITLIST_CONFIRMATION_API_PATHS.confirmation.slice(1),
    WAITLIST_CONFIRMATION_ROUTE,
    { id: "bounded-contexts/sales/waitlist/confirmation" },
  ),
];
