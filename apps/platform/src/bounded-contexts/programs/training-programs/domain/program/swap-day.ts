import type { ClockPort } from "../clock-port";
import { CalendarDay } from "./calendar-day";
import type { ClientTimeZonePort } from "./client-time-zone-port";
import type { ZonedDaysPort } from "./zoned-days-port";

const UTC = "UTC";

export type SwapDay = { day: CalendarDay; timeZone: string };

type SwapDayRequest = { clientId: string; day: string };

type SwapDayReadingOptions = {
  clientTimeZonePort: ClientTimeZonePort;
  zonedDaysPort: ZonedDaysPort;
  clockPort: ClockPort;
};

/** The date a client asks to change, on the calendar of the time zone her client record holds, UTC when it holds none. */
export class SwapDayReading {
  constructor(private readonly options: SwapDayReadingOptions) {}

  /** Null when the text is no calendar day, or the day is before her today. */
  async of({ clientId, day }: SwapDayRequest): Promise<SwapDay | null> {
    const { clientTimeZonePort, zonedDaysPort, clockPort } = this.options;
    const timeZone = (await clientTimeZonePort.timeZoneOf(clientId)) ?? UTC;
    const today = zonedDaysPort.dayOf(clockPort.now(), timeZone);
    const asked = CalendarDay.fromIso(day);

    if (!today || !asked || asked.compareTo(today) < 0) {
      return null;
    }

    return { day: asked, timeZone };
  }
}
