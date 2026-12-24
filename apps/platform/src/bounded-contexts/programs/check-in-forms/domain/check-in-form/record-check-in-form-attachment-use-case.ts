import type { ClockPort } from "../clock-port";

import {
  type AddedAttachment,
  type AttachmentReference,
  type AttachmentRefusal,
  CheckInFormAttachment,
  MAX_ATTACHMENTS_PER_FORM,
  MAX_UNSENT_ATTACHMENTS_PER_CLIENT,
} from "./check-in-form-attachment";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { CheckInFormIdsPort } from "./check-in-form-ids-port";
import type { CheckInFormsPort } from "./check-in-forms-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import { endGoneUnfinishedCheckInForm } from "./end-gone-unfinished-check-in-form";
import type { PublishedProgramPort } from "./published-program-port";
import type { StoredAttachmentFile } from "./store-check-in-form-attachment-file-use-case";
import type { UnfinishedCheckInFormsPort } from "./unfinished-check-in-forms-port";

export type RecordCheckInFormAttachmentResult =
  | { status: "refused"; refusal: AttachmentRefusal }
  | {
      status: "added";
      attachment: AddedAttachment;
      /** Files whose records this unit of work removed, to delete once it commits. */
      droppedFiles: AttachmentReference[];
    };

type RecordCheckInFormAttachmentCommand = {
  sendId: string;
  givenName: string;
  file: StoredAttachmentFile;
};

type RecordCheckInFormAttachmentUseCaseOptions = {
  coachingEndedPort: CoachingEndedPort;
  publishedProgramPort: Pick<PublishedProgramPort, "findFor">;
  checkInFormsPort: Pick<CheckInFormsPort, "listSentLocked">;
  checkInFormIdsPort: Pick<CheckInFormIdsPort, "sendIdAfter">;
  unfinishedCheckInFormsPort: Pick<
    UnfinishedCheckInFormsPort,
    "findOf" | "removeOf" | "noteChange"
  >;
  checkInFormAttachmentsPort: Pick<
    CheckInFormAttachmentsPort,
    "add" | "listUnsentOf" | "removeUnsent"
  >;
  clockPort: ClockPort;
};

type Room =
  | { status: "refused"; refusal: AttachmentRefusal }
  | { status: "room"; droppable: CheckInFormAttachment[] };

export class RecordCheckInFormAttachmentUseCase {
  constructor(
    private readonly options: RecordCheckInFormAttachmentUseCaseOptions,
  ) {}

  async execute(
    command: RecordCheckInFormAttachmentCommand,
  ): Promise<RecordCheckInFormAttachmentResult> {
    const { clientId } = command.file;
    const standing = await this.formStandingRefusal(clientId);
    if (standing !== null) {
      return { status: "refused", refusal: standing };
    }

    const storedAt = this.options.clockPort.now();
    const room = await this.roomFor({
      clientId,
      sendId: command.sendId,
      now: storedAt,
    });
    if (room.status === "refused") {
      return room;
    }

    const droppedFiles = [
      ...(await endGoneUnfinishedCheckInForm({
        clientId,
        now: storedAt,
        unfinishedCheckInFormsPort: this.options.unfinishedCheckInFormsPort,
        checkInFormAttachmentsPort: this.options.checkInFormAttachmentsPort,
      })),
      ...(await this.dropOldest(room.droppable)),
    ];
    const attachment = {
      id: command.file.id,
      kind: command.file.kind,
      name: CheckInFormAttachment.fileNameOf(command.givenName),
      sizeBytes: command.file.sizeBytes,
    };
    await this.options.checkInFormAttachmentsPort.add(
      CheckInFormAttachment.added({
        id: attachment.id,
        clientId,
        sendId: command.sendId,
        kind: attachment.kind,
        fileName: attachment.name,
        sizeBytes: attachment.sizeBytes,
        storedAt,
        reference: command.file.reference,
      }),
    );
    await this.options.unfinishedCheckInFormsPort.noteChange({
      clientId,
      sendId: command.sendId,
      at: storedAt,
    });

    return { status: "added", attachment, droppedFiles };
  }

  private async formStandingRefusal(
    clientId: string,
  ): Promise<AttachmentRefusal | null> {
    if (await this.options.coachingEndedPort.hasEnded(clientId)) {
      return "coaching-ended";
    }

    const program = await this.options.publishedProgramPort.findFor(clientId);

    return program === null ? "no-program" : null;
  }

  private async roomFor(adding: {
    clientId: string;
    sendId: string;
    now: Date;
  }): Promise<Room> {
    const sentForms = await this.options.checkInFormsPort.listSentLocked(
      adding.clientId,
    );
    const nextSendId = this.options.checkInFormIdsPort.sendIdAfter({
      clientId: adding.clientId,
      sentForms: sentForms.length,
    });
    if (adding.sendId !== nextSendId) {
      return { status: "refused", refusal: "already-sent" };
    }

    const held = (
      await this.options.checkInFormAttachmentsPort.listUnsentOf(
        adding.clientId,
      )
    ).filter((attachment) => !attachment.isGoneAt(adding.now));
    const others = held.filter(
      (attachment) => !attachment.wasAddedUnder(adding.sendId),
    );
    if (held.length - others.length >= MAX_ATTACHMENTS_PER_FORM) {
      return { status: "refused", refusal: "too-many" };
    }

    const overflow = held.length + 1 - MAX_UNSENT_ATTACHMENTS_PER_CLIENT;

    return {
      status: "room",
      droppable: others.slice(0, Math.max(overflow, 0)),
    };
  }

  private async dropOldest(
    droppable: readonly CheckInFormAttachment[],
  ): Promise<AttachmentReference[]> {
    const droppedFiles: AttachmentReference[] = [];

    for (const attachment of droppable) {
      const { id, reference } = attachment.toSnapshot();
      const removal =
        await this.options.checkInFormAttachmentsPort.removeUnsent(id);
      if (removal === "removed") {
        droppedFiles.push(reference);
      }
    }

    return droppedFiles;
  }
}
