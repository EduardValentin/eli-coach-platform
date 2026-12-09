import type { ConfirmationLink } from "./confirmation-link";
import {
  Waitlist,
  type WaitlistConfirmedOutcome,
  type WaitlistSignupPricing,
} from "./waitlist";

export type ConfirmationLinkMeaning =
  "invalid" | "ready" | WaitlistConfirmedOutcome;

export type LinkedEntryConfirmation =
  | { status: "unconfirmed" }
  | { status: "confirmed"; pricing: WaitlistSignupPricing };

type FoundConfirmationLinkProps = {
  entry: LinkedEntryConfirmation;
  link: ConfirmationLink;
};

export class FoundConfirmationLink {
  readonly entry: LinkedEntryConfirmation;
  readonly link: ConfirmationLink;

  private constructor(props: FoundConfirmationLinkProps) {
    this.entry = props.entry;
    this.link = props.link;
  }

  static reconstitute(
    props: FoundConfirmationLinkProps,
  ): FoundConfirmationLink {
    return new FoundConfirmationLink(props);
  }

  static meaningOf(
    found: FoundConfirmationLink | null,
    now: Date,
  ): ConfirmationLinkMeaning {
    if (found === null || !found.link.isUsable(now)) {
      return "invalid";
    }

    if (found.entry.status === "unconfirmed") {
      return "ready";
    }

    return Waitlist.confirmedOutcomeOf(found.entry.pricing);
  }
}
