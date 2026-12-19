import type { ClockPort } from "../clock-port";

import type { AttachmentContentsPort } from "./attachment-contents-port";
import {
  type AttachmentKind,
  CheckInFormAttachment,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_FORM,
  MAX_UNSENT_ATTACHMENTS_PER_CLIENT,
} from "./check-in-form-attachment";
import type { CheckInFormAttachmentStorePort } from "./check-in-form-attachment-store-port";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { CheckInFormIdsPort } from "./check-in-form-ids-port";
import type { CheckInFormsPort } from "./check-in-forms-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import type { OwnClientPort } from "./own-client-port";
import type { PublishedProgramPort } from "./published-program-port";

export type AttachmentRefusal =
  | "wrong-kind"
  | "too-large"
  | "unreadable"
  | "too-many"
  | "already-sent"
  | "no-program"
  | "coaching-ended";

type AddedAttachment = {
  id: string;
  kind: AttachmentKind;
  name: string;
  sizeBytes: number;
};

export type AddCheckInFormAttachmentResult =
  | { status: "added"; attachment: AddedAttachment }
  | { status: "refused"; refusal: AttachmentRefusal }
  | { status: "no-client" };

type AddCheckInFormAttachmentCommand = {
  authSubjectId: string;
  sendId: string;
  file: { name: string; bytes: Uint8Array };
};

type AddCheckInFormAttachmentUseCaseOptions = {
  ownClientPort: OwnClientPort;
  coachingEndedPort: CoachingEndedPort;
  publishedProgramPort: PublishedProgramPort;
  checkInFormsPort: Pick<CheckInFormsPort, "listSentLocked">;
  checkInFormAttachmentsPort: Pick<
    CheckInFormAttachmentsPort,
    "add" | "listUnsentOf" | "removeUnsent"
  >;
  checkInFormAttachmentStorePort: CheckInFormAttachmentStorePort;
  attachmentContentsPort: AttachmentContentsPort;
  checkInFormIdsPort: CheckInFormIdsPort;
  clockPort: ClockPort;
};

type Adder =
  | { status: "no-client" }
  | { status: "refused"; refusal: AttachmentRefusal }
  | { status: "found"; clientId: string };

type Prepared = { kind: AttachmentKind; bytes: Uint8Array };

type Room =
  | { status: "refused"; refusal: AttachmentRefusal }
  | { status: "room"; droppable: CheckInFormAttachment[] };

export class AddCheckInFormAttachmentUseCase {
  constructor(
    private readonly options: AddCheckInFormAttachmentUseCaseOptions,
  ) {}

  async execute(
    command: AddCheckInFormAttachmentCommand,
  ): Promise<AddCheckInFormAttachmentResult> {
    const adder = await this.adderOf(command.authSubjectId);
    if (adder.status !== "found") {
      return adder;
    }

    if (command.file.bytes.byteLength > MAX_ATTACHMENT_BYTES) {
      return { status: "refused", refusal: "too-large" };
    }

    const contents = await this.options.attachmentContentsPort.prepare(
      command.file.bytes,
    );
    if (contents.status === "refused") {
      return contents;
    }

    const storedAt = this.options.clockPort.now();
    const room = await this.roomFor({
      clientId: adder.clientId,
      sendId: command.sendId,
      now: storedAt,
    });
    if (room.status === "refused") {
      return room;
    }

    const dropped = await this.dropOldest(room.droppable);
    const attachment = await this.stored({
      clientId: adder.clientId,
      sendId: command.sendId,
      fileName: CheckInFormAttachment.fileNameOf(command.file.name),
      prepared: contents,
      storedAt,
    });
    await this.deleteFilesOf(dropped);

    return { status: "added", attachment };
  }

  private async adderOf(authSubjectId: string): Promise<Adder> {
    const clientId = await this.options.ownClientPort.clientIdOf(authSubjectId);
    if (clientId === null) {
      return { status: "no-client" };
    }

    if (await this.options.coachingEndedPort.hasEnded(clientId)) {
      return { status: "refused", refusal: "coaching-ended" };
    }

    const program = await this.options.publishedProgramPort.findFor(clientId);

    return program === null
      ? { status: "refused", refusal: "no-program" }
      : { status: "found", clientId };
  }

  private async roomFor(adding: {
    clientId: string;
    sendId: string;
    now: Date;
  }): Promise<Room> {
    const sentForms = await this.options.checkInFormsPort.listSentLocked(
      adding.clientId,
    );
    if (sentForms.some((form) => form.sendId === adding.sendId)) {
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

  /** Removes the records only; their files go once the new record exists. */
  private async dropOldest(
    droppable: readonly CheckInFormAttachment[],
  ): Promise<CheckInFormAttachment[]> {
    const dropped: CheckInFormAttachment[] = [];

    for (const attachment of droppable) {
      const removal =
        await this.options.checkInFormAttachmentsPort.removeUnsent(
          attachment.toSnapshot().id,
        );
      if (removal === "removed") {
        dropped.push(attachment);
      }
    }

    return dropped;
  }

  private async stored(adding: {
    clientId: string;
    sendId: string;
    fileName: string;
    prepared: Prepared;
    storedAt: Date;
  }): Promise<AddedAttachment> {
    const id = this.options.checkInFormIdsPort.generate();
    const reference = await this.options.checkInFormAttachmentStorePort.store(
      { clientId: adding.clientId, attachmentId: id },
      adding.prepared.bytes,
    );
    const attachment = {
      id,
      kind: adding.prepared.kind,
      name: adding.fileName,
      sizeBytes: adding.prepared.bytes.byteLength,
    };

    try {
      await this.options.checkInFormAttachmentsPort.add(
        CheckInFormAttachment.added({
          id,
          clientId: adding.clientId,
          sendId: adding.sendId,
          kind: attachment.kind,
          fileName: attachment.name,
          sizeBytes: attachment.sizeBytes,
          storedAt: adding.storedAt,
          reference,
        }),
      );
    } catch (error) {
      await this.options.checkInFormAttachmentStorePort.delete(reference);
      throw error;
    }

    return attachment;
  }

  private async deleteFilesOf(
    dropped: readonly CheckInFormAttachment[],
  ): Promise<void> {
    for (const attachment of dropped) {
      await this.options.checkInFormAttachmentStorePort.delete(
        attachment.toSnapshot().reference,
      );
    }
  }
}
