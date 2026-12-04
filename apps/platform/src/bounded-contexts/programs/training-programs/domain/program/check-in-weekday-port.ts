import type { Weekday } from "./vocabulary";

export interface CheckInWeekdayPort {
  preferredWeekdayOf(clientId: string): Promise<Weekday | null>;
}
