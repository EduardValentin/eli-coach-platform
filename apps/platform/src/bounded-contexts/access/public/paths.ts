import type { AccountRole } from "./session";

export const SIGN_IN_ROUTE_SEGMENT = "sign-in";
export const SIGN_IN_PATH = `/${SIGN_IN_ROUTE_SEGMENT}`;

export const SIGN_IN_FAILED_ROUTE_SEGMENT = "sign-in-failed";
export const SIGN_IN_FAILED_PATH = `/${SIGN_IN_FAILED_ROUTE_SEGMENT}`;

export const INVITATION_ROUTE_SEGMENT = "invitation";
export const INVITATION_PATH = `/${INVITATION_ROUTE_SEGMENT}`;

export function invitationPath(link: { token: string }): string {
  return `${INVITATION_PATH}#${link.token}`;
}

export const INVITATION_RESOLUTION_API_PATH = "/api/clients/invitation";

export const CLERK_WEBHOOKS_API_PATH = "/api/clerk/webhooks";

export const CLIENT_PORTAL_ROUTE_SEGMENT = "client";
export const CLIENT_PORTAL_PATH = `/${CLIENT_PORTAL_ROUTE_SEGMENT}`;

export const COACH_PORTAL_ROUTE_SEGMENT = "coach";
export const COACH_PORTAL_PATH = `/${COACH_PORTAL_ROUTE_SEGMENT}`;

export const PORTAL_PATH_BY_ROLE = {
  CLIENT: CLIENT_PORTAL_PATH,
  COACH: COACH_PORTAL_PATH,
} satisfies Record<AccountRole, string>;

const PORTAL_ROUTE_SEGMENTS = [
  COACH_PORTAL_ROUTE_SEGMENT,
  CLIENT_PORTAL_ROUTE_SEGMENT,
] as const;

export type PortalRouteSegment = (typeof PORTAL_ROUTE_SEGMENTS)[number];

export function portalForPathname(
  pathname: string,
): PortalRouteSegment | undefined {
  const firstSegment = pathname.split("/")[1];
  return PORTAL_ROUTE_SEGMENTS.find((segment) => segment === firstSegment);
}

export type PortalRouteHandle = { portal: PortalRouteSegment };

export function isPortalRouteHandle(
  handle: unknown,
): handle is PortalRouteHandle {
  return (
    typeof handle === "object" &&
    handle !== null &&
    "portal" in handle &&
    PORTAL_ROUTE_SEGMENTS.some((segment) => segment === handle.portal)
  );
}
