import { COACH_PORTAL_PATH } from "../../../access/public/paths";

export const COACH_PROMO_SIGNUPS_ROUTE_SEGMENT = "promos";

export const COACH_PROMO_SIGNUPS_PATH = `${COACH_PORTAL_PATH}/${COACH_PROMO_SIGNUPS_ROUTE_SEGMENT}`;

export const WAITLIST_API_PATH = "/api/waitlist";

export const WAITLIST_CONFIRMATION_ROUTE_SEGMENT = "waitlist/confirm";
const WAITLIST_CONFIRMATION_PATH = `/${WAITLIST_CONFIRMATION_ROUTE_SEGMENT}`;

export const WAITLIST_CONFIRMATION_API_PATHS = {
  resolution: "/api/waitlist/confirmation/resolution",
  confirmation: "/api/waitlist/confirmation",
} as const;

export function waitlistConfirmationPath(token: string): string {
  return `${WAITLIST_CONFIRMATION_PATH}#${token}`;
}
