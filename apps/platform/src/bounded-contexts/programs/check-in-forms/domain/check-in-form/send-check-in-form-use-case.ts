import type { ClockPort } from "../clock-port";

import { CalendarDay } from "./calendar-day";
import { CheckInForm } from "./check-in-form";
import {
  CheckInFormAnswers,
  type CheckInFormDraft,
  type CheckInFormProblem,
} from "./check-in-form-answers";
import type { CheckInFormIdsPort } from "./check-in-form-ids-port";
import type { CheckInFormsPort } from "./check-in-forms-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import { FormTurn, type NextSend } from "./form-turn";
import type { OwnClientPort } from "./own-client-port";
import type {
  PublishedProgram,
  PublishedProgramPort,
} from "./published-program-port";
import type { WeeklyCallsPort } from "./weekly-calls-port";
import type { ZonedDaysPort } from "./zoned-days-port";

export type SendCheckInFormResult =
  | { status: "sent" }
  | { status: "no-client" | "coaching-ended" | "no-form" }
  | { status: "invalid"; problems: CheckInFormProblem[] }
  | { status: "already-sent"; nextSend: NextSend };

type SendCheckInFormCommand = {
  authSubjectId: string;
  sendId: string;
  timeZone: string | null;
  draft: CheckInFormDraft;
};

type SendCheckInFormUseCaseOptions = {
  ownClientPort: OwnClientPort;
  coachingEndedPort: CoachingEndedPort;
  publishedProgramPort: PublishedProgramPort;
  weeklyCallsPort: WeeklyCallsPort;
  zonedDaysPort: ZonedDaysPort;
  checkInFormsPort: Pick<CheckInFormsPort, "listSentLocked" | "add">;
  checkInFormIdsPort: CheckInFormIdsPort;
  clockPort: ClockPort;
};

type Sender =
  | { status: "no-client" | "coaching-ended" | "no-form" }
  | { status: "found"; clientId: string; program: PublishedProgram };

export class SendCheckInFormUseCase {
  constructor(private readonly options: SendCheckInFormUseCaseOptions) {}

  async execute(
    command: SendCheckInFormCommand,
  ): Promise<SendCheckInFormResult> {
    const sender = await this.senderOf(command.authSubjectId);
    if (sender.status !== "found") {
      return { status: sender.status };
    }

    const sentForms = await this.options.checkInFormsPort.listSentLocked(
      sender.clientId,
    );
    if (sentForms.some((form) => form.sendId === command.sendId)) {
      return { status: "sent" };
    }

    const validated = CheckInFormAnswers.from(command.draft);
    if (validated.status === "invalid") {
      return { status: "invalid", problems: validated.problems };
    }

    const sentAt = this.options.clockPort.now();
    const turn = await this.turnAt({
      sender,
      sentAt,
      timeZone: command.timeZone,
    });
    const standing = turn.standingAmong(sentForms);
    if (standing.status === "sent") {
      return { status: "already-sent", nextSend: standing.nextSend };
    }

    await this.options.checkInFormsPort.add(
      CheckInForm.sent({
        id: this.options.checkInFormIdsPort.generate(),
        clientId: sender.clientId,
        programId: sender.program.programId,
        sendId: command.sendId,
        sentAt,
        turn,
        answers: validated.answers,
      }),
    );

    return { status: "sent" };
  }

  private async senderOf(authSubjectId: string): Promise<Sender> {
    const clientId = await this.options.ownClientPort.clientIdOf(authSubjectId);
    if (clientId === null) {
      return { status: "no-client" };
    }

    if (await this.options.coachingEndedPort.hasEnded(clientId)) {
      return { status: "coaching-ended" };
    }

    const program = await this.options.publishedProgramPort.findFor(clientId);

    return program === null
      ? { status: "no-form" }
      : { status: "found", clientId, program };
  }

  private async turnAt(moment: {
    sender: Extract<Sender, { status: "found" }>;
    sentAt: Date;
    timeZone: string | null;
  }): Promise<FormTurn> {
    const nextWeeklyCall = await this.options.weeklyCallsPort.nextAfter({
      clientId: moment.sender.clientId,
      after: moment.sentAt,
    });

    return FormTurn.at({
      nextWeeklyCall,
      dayOne: this.dayOf(moment.sender.program.dayOne, moment.timeZone),
      today: this.dayOf(moment.sentAt, moment.timeZone),
    });
  }

  private dayOf(instant: Date, timeZone: string | null): CalendarDay {
    const zoned =
      timeZone === null
        ? null
        : this.options.zonedDaysPort.dayOf(instant, timeZone);

    return zoned ?? utcDayOf(instant);
  }
}

function utcDayOf(instant: Date): CalendarDay {
  return CalendarDay.of(
    instant.getUTCFullYear(),
    instant.getUTCMonth() + 1,
    instant.getUTCDate(),
  );
}
