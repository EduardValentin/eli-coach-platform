export type CheckInWeekdayDto = {
  clientId: string;
  preferredCheckInWeekday:
    | "sunday"
    | "monday"
    | "tuesday"
    | "wednesday"
    | "thursday"
    | "friday"
    | "saturday"
    | null;
};

export interface CheckInWeekdayFacade {
  checkInWeekdayOf(clientId: string): Promise<CheckInWeekdayDto>;
}
