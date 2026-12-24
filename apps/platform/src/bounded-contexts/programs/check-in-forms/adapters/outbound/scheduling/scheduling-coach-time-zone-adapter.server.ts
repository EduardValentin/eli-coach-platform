import type { CoachTimeZonePort } from "~/bounded-contexts/programs/check-in-forms/domain/form-sent-notice";
import type { OpenSlotsFacade } from "~/bounded-contexts/scheduling/public/open-slots-facade";

export class SchedulingCoachTimeZoneAdapter implements CoachTimeZonePort {
  constructor(
    private readonly openSlotsFacade: Pick<OpenSlotsFacade, "coachWeek">,
  ) {}

  async read(): Promise<string> {
    const week = await this.openSlotsFacade.coachWeek();

    return week.timeZone;
  }
}
