import type { CalendarDay } from "../check-in-form";

export type ClientClock = {
  read(instant: Date): { day: CalendarDay; hour: number };
};

/** Her day and hour, in the time zone on her client record. */
export interface ClientMomentsPort {
  clockOf(clientId: string): Promise<ClientClock | null>;
}
