export const WAITLIST_API_PATH = "/api/waitlist";

const WAITLIST_CONFIRMATION_PATH = "/waitlist/confirm";

export const WAITLIST_CONFIRMATION_API_PATHS = {
  resolution: "/api/waitlist/confirmation/resolution",
  confirmation: "/api/waitlist/confirmation",
} as const;

export function waitlistConfirmationPath(token: string): string {
  return `${WAITLIST_CONFIRMATION_PATH}#${token}`;
}
