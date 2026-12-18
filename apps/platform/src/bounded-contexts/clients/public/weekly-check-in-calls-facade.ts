export type WeeklyCheckInCallDto = { checkInId: string; startsAt: string };

export interface WeeklyCheckInCallsFacade {
  nextWeeklyCallOf(query: {
    clientId: string;
    after: string;
  }): Promise<WeeklyCheckInCallDto | null>;
}
