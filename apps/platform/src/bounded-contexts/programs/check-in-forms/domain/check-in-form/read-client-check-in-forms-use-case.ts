import type { ClockPort } from "../clock-port";

import type { CalendarDay } from "./calendar-day";
import type { SentFormForCoach } from "./check-in-form";
import type { CheckInFormsPort } from "./check-in-forms-port";
import type { ClientTimeZonePort } from "./client-time-zone-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import { FormTurn } from "./form-turn";
import type { PublishedProgramPort } from "./published-program-port";
import { utcDayOf } from "./utc-day-of";
import type { WeeklyCallsPort } from "./weekly-calls-port";
import type { ZonedDaysPort } from "./zoned-days-port";

export type FormExpectation =
  | { status: "nothing-due" }
  | { status: "awaiting-program" }
  | { status: "first-due-on"; day: CalendarDay }
  | { status: "due-since"; day: CalendarDay };

export type ClientCheckInFormsReading =
  | { status: "unknown-client" }
  | {
      status: "forms";
      forms: SentFormForCoach[];
      expectation: FormExpectation;
    };

type ReadClientCheckInFormsUseCaseOptions = {
  clientTimeZonePort: ClientTimeZonePort;
  coachingEndedPort: CoachingEndedPort;
  publishedProgramPort: Pick<PublishedProgramPort, "findFor">;
  weeklyCallsPort: WeeklyCallsPort;
  zonedDaysPort: ZonedDaysPort;
  checkInFormsPort: Pick<CheckInFormsPort, "listSent" | "listSentForCoach">;
  clockPort: ClockPort;
};

export class ReadClientCheckInFormsUseCase {
  constructor(private readonly options: ReadClientCheckInFormsUseCaseOptions) {}

  async execute(query: {
    clientId: string;
  }): Promise<ClientCheckInFormsReading> {
    const timeZone = await this.options.clientTimeZonePort.timeZoneOf(
      query.clientId,
    );
    if (timeZone === null) {
      return { status: "unknown-client" };
    }

    const [forms, expectation] = await Promise.all([
      this.options.checkInFormsPort.listSentForCoach(query.clientId),
      this.expectationOf({ clientId: query.clientId, timeZone }),
    ]);

    return { status: "forms", forms, expectation };
  }

  private async expectationOf(client: {
    clientId: string;
    timeZone: string;
  }): Promise<FormExpectation> {
    const { clientId, timeZone } = client;
    const now = this.options.clockPort.now();
    const [coachingEnded, program, nextWeeklyCall, sentForms] =
      await Promise.all([
        this.options.coachingEndedPort.hasEnded(clientId),
        this.options.publishedProgramPort.findFor(clientId),
        this.options.weeklyCallsPort.nextAfter({ clientId, after: now }),
        this.options.checkInFormsPort.listSent(clientId),
      ]);
    if (coachingEnded) {
      return { status: "nothing-due" };
    }
    if (program === null) {
      return { status: "awaiting-program" };
    }

    const turn = FormTurn.at({
      nextWeeklyCall,
      dayOne: this.dayOf(program.dayOne, timeZone),
      today: this.dayOf(now, timeZone),
    });
    const datedForms = sentForms.map((form) => ({
      ...form,
      sentOn: this.dayOf(form.sentAt, timeZone),
    }));
    const day = turn.dueDayAmong(datedForms);
    if (turn.isFormDueAmong(datedForms)) {
      return { status: "due-since", day };
    }

    return datedForms.length === 0
      ? { status: "first-due-on", day }
      : { status: "nothing-due" };
  }

  private dayOf(instant: Date, timeZone: string): CalendarDay {
    return (
      this.options.zonedDaysPort.dayOf(instant, timeZone) ?? utcDayOf(instant)
    );
  }
}
