import type { ClockPort } from "../clock-port";

import { CalendarDay } from "./calendar-day";
import { CheckInForm } from "./check-in-form";
import {
  type AttachmentsProblem,
  CheckInFormAttachment,
} from "./check-in-form-attachment";
import type { CheckInFormAttachmentStorePort } from "./check-in-form-attachment-store-port";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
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
  | {
      status: "invalid";
      problems: CheckInFormProblem[];
      attachmentsProblem: AttachmentsProblem | null;
    }
  | { status: "already-sent"; nextSend: NextSend };

type SendCheckInFormCommand = {
  authSubjectId: string;
  sendId: string;
  timeZone: string | null;
  draft: CheckInFormDraft;
  attachmentIds: readonly string[];
};

type SendCheckInFormUseCaseOptions = {
  ownClientPort: OwnClientPort;
  coachingEndedPort: CoachingEndedPort;
  publishedProgramPort: PublishedProgramPort;
  weeklyCallsPort: WeeklyCallsPort;
  zonedDaysPort: ZonedDaysPort;
  checkInFormsPort: Pick<CheckInFormsPort, "listSentLocked" | "add">;
  checkInFormIdsPort: CheckInFormIdsPort;
  checkInFormAttachmentsPort: Pick<
    CheckInFormAttachmentsPort,
    "listUnsentOf" | "tie"
  >;
  checkInFormAttachmentStorePort: Pick<
    CheckInFormAttachmentStorePort,
    "exists"
  >;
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

    const sentAt = this.options.clockPort.now();
    const validated = CheckInFormAnswers.from(command.draft);
    const attachmentsProblem = await this.attachmentsProblemOf({
      command,
      clientId: sender.clientId,
      sentAt,
    });
    if (validated.status === "invalid" || attachmentsProblem !== null) {
      return {
        status: "invalid",
        problems: validated.status === "invalid" ? validated.problems : [],
        attachmentsProblem,
      };
    }

    const turn = await this.turnAt({
      sender,
      sentAt,
      timeZone: command.timeZone,
    });
    const standing = turn.standingAmong(sentForms);
    if (standing.status === "sent") {
      return { status: "already-sent", nextSend: standing.nextSend };
    }

    const formId = this.options.checkInFormIdsPort.generate();
    await this.options.checkInFormsPort.add(
      CheckInForm.sent({
        id: formId,
        clientId: sender.clientId,
        programId: sender.program.programId,
        sendId: command.sendId,
        sentAt,
        turn,
        answers: validated.answers,
      }),
    );
    await this.tieListed({ formId, attachmentIds: command.attachmentIds });

    return { status: "sent" };
  }

  private async attachmentsProblemOf(sending: {
    command: SendCheckInFormCommand;
    clientId: string;
    sentAt: Date;
  }): Promise<AttachmentsProblem | null> {
    const { attachmentIds, sendId } = sending.command;
    if (attachmentIds.length === 0) {
      return null;
    }

    const unsent = await this.options.checkInFormAttachmentsPort.listUnsentOf(
      sending.clientId,
    );
    const listed = unsent.filter(
      (attachment) =>
        attachmentIds.includes(attachment.toSnapshot().id) &&
        attachment.wasAddedUnder(sendId) &&
        !attachment.isGoneAt(sending.sentAt),
    );
    const sendable: string[] = [];
    for (const attachment of listed) {
      const { id, reference } = attachment.toSnapshot();
      if (await this.options.checkInFormAttachmentStorePort.exists(reference)) {
        sendable.push(id);
      }
    }

    return CheckInFormAttachment.listedProblemOf({
      listed: attachmentIds,
      sendable,
    });
  }

  private async tieListed(tying: {
    formId: string;
    attachmentIds: readonly string[];
  }): Promise<void> {
    if (tying.attachmentIds.length === 0) {
      return;
    }

    const tied = await this.options.checkInFormAttachmentsPort.tie(tying);
    // Throwing fails her unit of work, so neither the form nor any tie is kept.
    if (tied !== tying.attachmentIds.length) {
      throw new Error(
        "A listed check-in form attachment was no longer unsent when the form was stored.",
      );
    }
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
