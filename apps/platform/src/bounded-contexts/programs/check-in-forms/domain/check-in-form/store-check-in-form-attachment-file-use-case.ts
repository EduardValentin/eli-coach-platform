import type { ClockPort } from "../clock-port";

import type { AttachmentContentsPort } from "./attachment-contents-port";
import type { AttachmentIncidentsPort } from "./attachment-incidents-port";
import {
  type AddedAttachment,
  type AttachmentKind,
  type AttachmentReference,
  type CheckInFormAttachment,
  MAX_ATTACHMENT_BYTES,
} from "./check-in-form-attachment";
import type { CheckInFormAttachmentStorePort } from "./check-in-form-attachment-store-port";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { OwnClientPort } from "./own-client-port";

export type StoredAttachmentFile = {
  clientId: string;
  id: string;
  kind: AttachmentKind;
  sizeBytes: number;
  reference: AttachmentReference;
};

export type StoreCheckInFormAttachmentFileResult =
  | { status: "no-client" | "not-found" }
  | {
      status: "refused";
      refusal: "too-large" | "wrong-kind" | "unreadable" | "already-sent";
    }
  /** An add of an id she already added under this send identity: the file it recorded. */
  | { status: "already-added"; attachment: AddedAttachment }
  | { status: "stored"; file: StoredAttachmentFile };

type StoreCheckInFormAttachmentFileCommand = {
  authSubjectId: string;
  attachmentId: string;
  sendId: string;
  bytes: Uint8Array;
};

type StoreCheckInFormAttachmentFileUseCaseOptions = {
  ownClientPort: OwnClientPort;
  attachmentContentsPort: AttachmentContentsPort;
  checkInFormAttachmentStorePort: Pick<CheckInFormAttachmentStorePort, "store">;
  checkInFormAttachmentsPort: Pick<CheckInFormAttachmentsPort, "findById">;
  attachmentIncidentsPort: AttachmentIncidentsPort;
  clockPort: ClockPort;
};

export class StoreCheckInFormAttachmentFileUseCase {
  constructor(
    private readonly options: StoreCheckInFormAttachmentFileUseCaseOptions,
  ) {}

  async execute(
    command: StoreCheckInFormAttachmentFileCommand,
  ): Promise<StoreCheckInFormAttachmentFileResult> {
    const clientId = await this.options.ownClientPort.clientIdOf(
      command.authSubjectId,
    );
    if (clientId === null) {
      return { status: "no-client" };
    }

    const earlier = await this.options.checkInFormAttachmentsPort.findById(
      command.attachmentId,
    );
    if (earlier !== null) {
      return this.addedAgain(earlier, { clientId, sendId: command.sendId });
    }

    if (command.bytes.byteLength > MAX_ATTACHMENT_BYTES) {
      return { status: "refused", refusal: "too-large" };
    }

    const contents = await this.options.attachmentContentsPort.prepare(
      command.bytes,
    );
    if (contents.status === "refused") {
      return contents;
    }

    const reference = await this.options.checkInFormAttachmentStorePort.store(
      { clientId, attachmentId: command.attachmentId },
      contents.bytes,
    );

    return {
      status: "stored",
      file: {
        clientId,
        id: command.attachmentId,
        kind: contents.kind,
        sizeBytes: contents.bytes.byteLength,
        reference,
      },
    };
  }

  private addedAgain(
    earlier: CheckInFormAttachment,
    adder: { clientId: string; sendId: string },
  ): StoreCheckInFormAttachmentFileResult {
    switch (
      earlier.addedAgainBy({ ...adder, now: this.options.clockPort.now() })
    ) {
      case "added":
        return { status: "already-added", attachment: earlier.asAdded() };
      case "sent":
        return { status: "refused", refusal: "already-sent" };
      case "refused":
        this.options.attachmentIncidentsPort.attachmentAccessRefused({
          requesterRole: "CLIENT",
          attachmentId: earlier.toSnapshot().id,
        });
        return { status: "not-found" };
      case "unavailable":
        return { status: "not-found" };
    }
  }
}
