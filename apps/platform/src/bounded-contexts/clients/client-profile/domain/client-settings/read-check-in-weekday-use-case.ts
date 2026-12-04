import type { ClientSettingsSourcePort } from "./client-settings-source-port";
import type { Weekday } from "./weekdays";

type ReadCheckInWeekdayUseCaseOptions = {
  clientSettingsSourcePort: ClientSettingsSourcePort;
};

export class ReadCheckInWeekdayUseCase {
  constructor(private readonly options: ReadCheckInWeekdayUseCaseOptions) {}

  async execute(clientId: string): Promise<Weekday | null> {
    const settings =
      await this.options.clientSettingsSourcePort.findByClientId(clientId);

    return settings?.toSnapshot().preferredCheckInWeekday ?? null;
  }
}
