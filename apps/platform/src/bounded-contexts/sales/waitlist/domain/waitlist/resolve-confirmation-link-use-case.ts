import type { ClockPort } from "./clock-port";
import type { ConfirmationLinkTokenHasherPort } from "./confirmation-link-token-hasher-port";
import type { ConfirmationLinkLookupPort } from "./confirmation-link-lookup-port";
import {
  FoundConfirmationLink,
  type ConfirmationLinkMeaning,
} from "./found-confirmation-link";

export type ConfirmationLinkResolution = {
  state: ConfirmationLinkMeaning;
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

    return {
      state: FoundConfirmationLink.meaningOf(
        found,
        this.options.clockPort.now(),
      ),
    };
  }
}
