import type { ClockPort } from "./clock-port";
import type { ConfirmationLinkTokenHasherPort } from "./confirmation-link-token-hasher-port";
import type { ConfirmationLinksPort } from "./confirmation-links-port";
import { confirmedOutcomeOf, type WaitlistConfirmedOutcome } from "./waitlist";

export type ConfirmationLinkResolution = {
  state: "ready" | WaitlistConfirmedOutcome | "invalid";
};

type ResolveConfirmationLinkUseCaseOptions = {
  clockPort: ClockPort;
  confirmationLinkTokenHasherPort: ConfirmationLinkTokenHasherPort;
  confirmationLinksPort: ConfirmationLinksPort;
};

export class ResolveConfirmationLinkUseCase {
  constructor(
    private readonly options: ResolveConfirmationLinkUseCaseOptions,
  ) {}

  async execute(rawToken: string): Promise<ConfirmationLinkResolution> {
    const found = await this.options.confirmationLinksPort.findByTokenSha256(
      this.options.confirmationLinkTokenHasherPort.sha256(rawToken),
    );

    if (!found || !found.link.isUsable(this.options.clockPort.now())) {
      return { state: "invalid" };
    }

    if (found.entry.status === "unconfirmed") {
      return { state: "ready" };
    }

    return { state: confirmedOutcomeOf(found.entry.pricing) };
  }
}
