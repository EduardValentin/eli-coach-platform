import type { ConfirmationLinksPort } from "./confirmation-links-port";

export type ConfirmationLinkLookupPort = Pick<
  ConfirmationLinksPort,
  "findByTokenSha256"
>;
