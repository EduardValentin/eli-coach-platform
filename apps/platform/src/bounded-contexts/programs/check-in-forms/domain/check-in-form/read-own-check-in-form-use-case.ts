import type { ClockPort } from "../clock-port";

import type { CheckInFormsPort } from "./check-in-forms-port";
import type { SentForm, WeeklyCall } from "./form-turn";
import type { OwnClientPort } from "./own-client-port";
import type { PublishedProgramPort } from "./published-program-port";
import type { WeeklyCallsPort } from "./weekly-calls-port";

export type OwnCheckInFormReading =
  | { status: "no-form" }
  | {
      status: "form";
      clientId: string;
      now: Date;
      dayOne: Date;
      nextWeeklyCall: WeeklyCall | null;
      sentForms: SentForm[];
    };

type ReadOwnCheckInFormUseCaseOptions = {
  ownClientPort: OwnClientPort;
  publishedProgramPort: Pick<PublishedProgramPort, "findFor">;
  weeklyCallsPort: WeeklyCallsPort;
  checkInFormsPort: Pick<CheckInFormsPort, "listSent">;
  clockPort: ClockPort;
};

export class ReadOwnCheckInFormUseCase {
  constructor(private readonly options: ReadOwnCheckInFormUseCaseOptions) {}

  async execute(query: {
    authSubjectId: string;
  }): Promise<OwnCheckInFormReading> {
    const clientId = await this.options.ownClientPort.clientIdOf(
      query.authSubjectId,
    );
    if (clientId === null) {
      return { status: "no-form" };
    }

    const program = await this.options.publishedProgramPort.findFor(clientId);
    if (program === null) {
      return { status: "no-form" };
    }

    const now = this.options.clockPort.now();
    const [nextWeeklyCall, sentForms] = await Promise.all([
      this.options.weeklyCallsPort.nextAfter({ clientId, after: now }),
      this.options.checkInFormsPort.listSent(clientId),
    ]);

    return {
      status: "form",
      clientId,
      now,
      dayOne: program.dayOne,
      nextWeeklyCall,
      sentForms,
    };
  }
}
