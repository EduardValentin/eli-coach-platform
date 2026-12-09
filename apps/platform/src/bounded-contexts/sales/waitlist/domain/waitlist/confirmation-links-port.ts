import type { ConfirmationLink } from "./confirmation-link";
import type { FoundConfirmationLink } from "./found-confirmation-link";

export type ConfirmationLinkIssue =
  { status: "issued"; link: ConfirmationLink } | { status: "limited" };

export interface ConfirmationLinksPort {
  issue(options: {
    at: Date;
    entryId: number;
    id: string;
    tokenSha256: string;
  }): Promise<ConfirmationLinkIssue>;
  replaceEarlierLinks(link: ConfirmationLink): Promise<void>;
  markUndelivered(link: ConfirmationLink): Promise<void>;
  findByTokenSha256(tokenSha256: string): Promise<FoundConfirmationLink | null>;
}
