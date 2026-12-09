import type { ClockPort } from "./clock-port";
import type { ConfirmationLinkTokenHasherPort } from "./confirmation-link-token-hasher-port";
import type { ConfirmationLinkLookupPort } from "./confirmation-link-lookup-port";
import { FoundConfirmationLink } from "./found-confirmation-link";
import type { WaitlistConfirmedOutcome } from "./waitlist";

export type ConfirmationLinkResolution = {
  state: "invalid" | "ready" | WaitlistConfirmedOutcome;
};

type ResolveConfirmationLinkUseCaseOptions = {
  clockPort: ClockPort;
  confirmationLinkTokenHasherPort: ConfirmationLinkTokenHasherPort;
  confirmationLinkLookupPort: ConfirmationLinkLookupPort;
};

export class ResolveConfirmationLinkUseCase {
  constructor(
    private readonly options: ResolveConfirmationLinkUseCaseOptions,
  ) {}

  async execute(rawToken: string): Promise<ConfirmationLinkResolution> {
    const found =
      await this.options.confirmationLinkLookupPort.findByTokenSha256(
        this.options.confirmationLinkTokenHasherPort.sha256(rawToken),
      );

    const meaning = FoundConfirmationLink.meaningOf(
      found,
      this.options.clockPort.now(),
    );

    return { state: meaning.state };
  }
}
