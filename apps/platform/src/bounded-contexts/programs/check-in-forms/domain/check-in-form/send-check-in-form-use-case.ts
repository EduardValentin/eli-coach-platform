import type { ClockPort } from "../clock-port";

import type { CalendarDay } from "./calendar-day";
import { CheckInForm } from "./check-in-form";
import {
  type AttachmentReference,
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
import { FormTurn, type NextSend, type SentForm } from "./form-turn";
import type { OwnClientPort } from "./own-client-port";
import type {
  PublishedProgram,
  PublishedProgramPort,
} from "./published-program-port";
import type { UnfinishedCheckInFormsPort } from "./unfinished-check-in-forms-port";
import { utcDayOf } from "./utc-day-of";
import type { WeeklyCallsPort } from "./weekly-calls-port";
import type { ZonedDaysPort } from "./zoned-days-port";

export type FirstFormSend = {
  formId: string;
  clientId: string;
  sentAt: Date;
  pain: "reported" | "none";
};

export type SendCheckInFormResult =
  | {
      status: "sent";
      droppedFiles: AttachmentReference[];
      /** Null for a retry, which stores nothing. */
      firstSend: FirstFormSend | null;
    }
  | { status: "sent-elsewhere"; nextSend: NextSend | null }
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
  publishedProgramPort: Pick<PublishedProgramPort, "findFor">;
  weeklyCallsPort: WeeklyCallsPort;
  zonedDaysPort: ZonedDaysPort;
  checkInFormsPort: Pick<
    CheckInFormsPort,
    "listSentLocked" | "findById" | "add"
  >;
  checkInFormIdsPort: CheckInFormIdsPort;
  checkInFormAttachmentsPort: Pick<
    CheckInFormAttachmentsPort,
    "listUnsentOf" | "listOfForm" | "tie" | "removeUnsent"
  >;
  unfinishedCheckInFormsPort: Pick<UnfinishedCheckInFormsPort, "removeOf">;
  checkInFormAttachmentStorePort: Pick<
    CheckInFormAttachmentStorePort,
    "exists"
  >;
  clockPort: ClockPort;
};

type Sender =
  | { status: "no-client" | "coaching-ended" | "no-form" }
  | { status: "found"; clientId: string; program: PublishedProgram };
type FoundSender = Extract<Sender, { status: "found" }>;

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
    const sentAt = this.options.clockPort.now();
    const repeated = sentForms.find((form) => form.sendId === command.sendId);
    if (repeated !== undefined) {
      return this.answerToRepeat({
        command,
        sender,
        sentAt,
        repeated,
        sentForms,
      });
    }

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
    await this.options.unfinishedCheckInFormsPort.removeOf(sender.clientId);

    return {
      status: "sent",
      droppedFiles: await this.removeUnsentOf(sender.clientId),
      firstSend: {
        formId,
        clientId: sender.clientId,
        sentAt,
        pain: validated.answers.toSnapshot().pain ? "reported" : "none",
      },
    };
  }

  /** A retry of her send is answered as sent; a send from a place that is stale since then stores nothing. */
  private async answerToRepeat(repeat: {
    command: SendCheckInFormCommand;
    sender: FoundSender;
    sentAt: Date;
    repeated: SentForm;
    sentForms: SentForm[];
  }): Promise<SendCheckInFormResult> {
    const { command, sender, sentAt, repeated, sentForms } = repeat;
    const form = await this.options.checkInFormsPort.findById(repeated.id);
    const validated = CheckInFormAnswers.from(command.draft);
    const tied = await this.options.checkInFormAttachmentsPort.listOfForm(
      repeated.id,
    );
    const isRetry =
      form !== null &&
      validated.status === "valid" &&
      form.wasSentWith({
        answers: validated.answers,
        attachmentIds: command.attachmentIds,
        tiedAttachmentIds: tied.map((file) => file.toSnapshot().id),
      });
    if (isRetry) {
      return { status: "sent", droppedFiles: [], firstSend: null };
    }

    const turn = await this.turnAt({
      sender,
      sentAt,
      timeZone: command.timeZone,
    });
    const standing = turn.standingAmong(sentForms);

    return {
      status: "sent-elsewhere",
      nextSend: standing.status === "sent" ? standing.nextSend : null,
    };
  }

  /** Answers the files whose records it removed, to delete once the unit of work commits. */
  private async removeUnsentOf(
    clientId: string,
  ): Promise<AttachmentReference[]> {
    const unsent =
      await this.options.checkInFormAttachmentsPort.listUnsentOf(clientId);
    const droppedFiles: AttachmentReference[] = [];
    for (const file of unsent) {
      const { id, reference } = file.toSnapshot();
      if (
        (await this.options.checkInFormAttachmentsPort.removeUnsent(id)) ===
        "removed"
      ) {
        droppedFiles.push(reference);
      }
    }

    return droppedFiles;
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
    sender: FoundSender;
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
