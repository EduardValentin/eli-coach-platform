import type {
  WeeklyCall,
  WeeklyCallsPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type { WeeklyCheckInCallsFacade } from "~/bounded-contexts/clients/public/weekly-check-in-calls-facade";

export class ClientsWeeklyCallsAdapter implements WeeklyCallsPort {
  constructor(
    private readonly weeklyCheckInCallsFacade: WeeklyCheckInCallsFacade,
  ) {}

  async nextAfter(query: {
    clientId: string;
    after: Date;
  }): Promise<WeeklyCall | null> {
    const next = await this.weeklyCheckInCallsFacade.nextWeeklyCallOf({
      clientId: query.clientId,
      after: query.after.toISOString(),
    });

    return next
      ? { id: next.checkInId, startsAt: new Date(next.startsAt) }
      : null;
  }
}
