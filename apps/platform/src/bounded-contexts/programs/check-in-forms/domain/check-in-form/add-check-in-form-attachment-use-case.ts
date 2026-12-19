import type { ClockPort } from "../clock-port";

import type { AttachmentContentsPort } from "./attachment-contents-port";
import {
  type AttachmentKind,
  type AttachmentReference,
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
import type { UnitOfWorkPort } from "./unit-of-work-port";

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
  unitOfWorkPort: UnitOfWorkPort;
};

type Adder =
  | { status: "no-client" }
  | { status: "refused"; refusal: AttachmentRefusal }
  | { status: "found"; clientId: string };

type Adding = {
  clientId: string;
  sendId: string;
  fileName: string;
  prepared: { kind: AttachmentKind; bytes: Uint8Array };
};

type Recorded =
  | { status: "refused"; refusal: AttachmentRefusal }
  | {
      status: "added";
      attachment: AddedAttachment;
      dropped: CheckInFormAttachment[];
    };

type Room =
  | { status: "refused"; refusal: AttachmentRefusal }
  | { status: "room"; droppable: CheckInFormAttachment[] };

type NewFile = { reference: AttachmentReference | null };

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

    const recorded = await this.recordedTogether({
      clientId: adder.clientId,
      sendId: command.sendId,
      fileName: CheckInFormAttachment.fileNameOf(command.file.name),
      prepared: contents,
    });
    if (recorded.status === "refused") {
      return recorded;
    }

    await this.deleteFilesOf(recorded.dropped);

    return { status: "added", attachment: recorded.attachment };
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

  /** A file stored for a unit of work that does not commit is deleted again. */
  private async recordedTogether(adding: Adding): Promise<Recorded> {
    const newFile: NewFile = { reference: null };

    try {
      return await this.options.unitOfWorkPort.run(() =>
        this.recorded(adding, newFile),
      );
    } catch (error) {
      if (newFile.reference !== null) {
        await this.deleteQuietly(newFile.reference);
      }
      throw error;
    }
  }

  private async recorded(adding: Adding, newFile: NewFile): Promise<Recorded> {
    const storedAt = this.options.clockPort.now();
    const room = await this.roomFor({ ...adding, now: storedAt });
    if (room.status === "refused") {
      return room;
    }

    const dropped = await this.dropOldest(room.droppable);
    const id = this.options.checkInFormIdsPort.generate();
    newFile.reference = await this.options.checkInFormAttachmentStorePort.store(
      { clientId: adding.clientId, attachmentId: id },
      adding.prepared.bytes,
    );
    const attachment = {
      id,
      kind: adding.prepared.kind,
      name: adding.fileName,
      sizeBytes: adding.prepared.bytes.byteLength,
    };
    await this.options.checkInFormAttachmentsPort.add(
      CheckInFormAttachment.added({
        id,
        clientId: adding.clientId,
        sendId: adding.sendId,
        kind: attachment.kind,
        fileName: attachment.name,
        sizeBytes: attachment.sizeBytes,
        storedAt,
        reference: newFile.reference,
      }),
    );

    return { status: "added", attachment, dropped };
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

  /** Removes the records only; their files go once the new record is committed. */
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

  /** A dropped file has no record any more, so a failed delete only leaves bytes nobody reaches. */
  private async deleteFilesOf(
    dropped: readonly CheckInFormAttachment[],
  ): Promise<void> {
    for (const attachment of dropped) {
      await this.deleteQuietly(attachment.toSnapshot().reference);
    }
  }

  private async deleteQuietly(reference: AttachmentReference): Promise<void> {
    await this.options.checkInFormAttachmentStorePort
      .delete(reference)
      .catch(() => undefined);
  }
}
