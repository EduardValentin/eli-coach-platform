import type { CoachingSubscriptionsPort } from "./coaching-subscriptions-port";

type ReadProgramWorkStartUseCaseOptions = {
  coachingSubscriptionsPort: Pick<
    CoachingSubscriptionsPort,
    "findCurrentForClient"
  >;
};

export class ReadProgramWorkStartUseCase {
  constructor(private readonly options: ReadProgramWorkStartUseCaseOptions) {}

  async execute(clientId: string): Promise<Date | null> {
    const subscription =
      await this.options.coachingSubscriptionsPort.findCurrentForClient(
        clientId,
      );

    return subscription?.programWorkStart() ?? null;
  }
}
