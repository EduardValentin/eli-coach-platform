import type {
  CheckInWeekdayPort,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type {
  CheckInWeekdayDto,
  CheckInWeekdayFacade,
} from "~/bounded-contexts/clients/public/check-in-weekday-facade";

type ClientsWeekday = NonNullable<CheckInWeekdayDto["preferredCheckInWeekday"]>;

const PROGRAM_WEEKDAY: Record<ClientsWeekday, Weekday> = {
  monday: "mon",
  tuesday: "tue",
  wednesday: "wed",
  thursday: "thu",
  friday: "fri",
  saturday: "sat",
  sunday: "sun",
};

export class ClientsCheckInWeekdayAdapter implements CheckInWeekdayPort {
  constructor(private readonly checkInWeekdayFacade: CheckInWeekdayFacade) {}

  async preferredWeekdayOf(clientId: string): Promise<Weekday | null> {
    const { preferredCheckInWeekday } =
      await this.checkInWeekdayFacade.checkInWeekdayOf(clientId);

    return preferredCheckInWeekday && PROGRAM_WEEKDAY[preferredCheckInWeekday];
  }
}
