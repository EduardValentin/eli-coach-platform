import type { CheckIn } from "./check-in";
import type { CheckInsPort } from "./check-ins-port";

type FindNextWeeklyCheckInUseCaseOptions = {
  checkInsPort: Pick<CheckInsPort, "findNextWeekly">;
};

export class FindNextWeeklyCheckInUseCase {
  constructor(private readonly options: FindNextWeeklyCheckInUseCaseOptions) {}

  execute(query: { clientId: string; after: Date }): Promise<CheckIn | null> {
    return this.options.checkInsPort.findNextWeekly(query);
  }
}
