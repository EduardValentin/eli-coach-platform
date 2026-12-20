import type { SentFormMoment } from "./check-in-form";
import type { CheckInFormsPort } from "./check-in-forms-port";
import type { OwnClientPort } from "./own-client-port";

type ListOwnSentCheckInFormsUseCaseOptions = {
  ownClientPort: OwnClientPort;
  checkInFormsPort: Pick<CheckInFormsPort, "listSentMomentsOf">;
};

export class ListOwnSentCheckInFormsUseCase {
  constructor(
    private readonly options: ListOwnSentCheckInFormsUseCaseOptions,
  ) {}

  async execute(query: { authSubjectId: string }): Promise<SentFormMoment[]> {
    const clientId = await this.options.ownClientPort.clientIdOf(
      query.authSubjectId,
    );
    if (clientId === null) {
      return [];
    }

    return this.options.checkInFormsPort.listSentMomentsOf(clientId);
  }
}
