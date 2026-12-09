import type { ConfirmationLink } from "./confirmation-link";
import type { WaitlistSignupPricing } from "./waitlist";

export type ConfirmationLinkIssue =
  { status: "issued"; link: ConfirmationLink } | { status: "limited" };

type EntryConfirmation =
  | { status: "unconfirmed" }
  | { status: "confirmed"; pricing: WaitlistSignupPricing };

export type FoundConfirmationLink = {
  entry: EntryConfirmation;
  link: ConfirmationLink;
};

export interface ConfirmationLinksPort {
  issue(options: {
    at: Date;
    entryId: number;
    tokenSha256: string;
  }): Promise<ConfirmationLinkIssue>;
  replaceEarlierLinks(link: ConfirmationLink): Promise<void>;
  markUndelivered(link: ConfirmationLink): Promise<void>;
  findByTokenSha256(tokenSha256: string): Promise<FoundConfirmationLink | null>;
}
