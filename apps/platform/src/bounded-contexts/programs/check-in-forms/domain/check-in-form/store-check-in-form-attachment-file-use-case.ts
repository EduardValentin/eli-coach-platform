import type { AttachmentContentsPort } from "./attachment-contents-port";
import {
  type AttachmentKind,
  type AttachmentReference,
  MAX_ATTACHMENT_BYTES,
} from "./check-in-form-attachment";
import type { CheckInFormAttachmentStorePort } from "./check-in-form-attachment-store-port";
import type { CheckInFormIdsPort } from "./check-in-form-ids-port";
import type { OwnClientPort } from "./own-client-port";

export type StoredAttachmentFile = {
  clientId: string;
  id: string;
  kind: AttachmentKind;
  sizeBytes: number;
  reference: AttachmentReference;
};

export type StoreCheckInFormAttachmentFileResult =
  | { status: "no-client" }
  | { status: "refused"; refusal: "too-large" | "wrong-kind" | "unreadable" }
  | { status: "stored"; file: StoredAttachmentFile };

type StoreCheckInFormAttachmentFileCommand = {
  authSubjectId: string;
  bytes: Uint8Array;
};

type StoreCheckInFormAttachmentFileUseCaseOptions = {
  ownClientPort: OwnClientPort;
  attachmentContentsPort: AttachmentContentsPort;
  checkInFormAttachmentStorePort: CheckInFormAttachmentStorePort;
  checkInFormIdsPort: CheckInFormIdsPort;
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

    if (command.bytes.byteLength > MAX_ATTACHMENT_BYTES) {
      return { status: "refused", refusal: "too-large" };
    }

    const contents = await this.options.attachmentContentsPort.prepare(
      command.bytes,
    );
    if (contents.status === "refused") {
      return contents;
    }

    const id = this.options.checkInFormIdsPort.generate();
    const reference = await this.options.checkInFormAttachmentStorePort.store(
      { clientId, attachmentId: id },
      contents.bytes,
    );

    return {
      status: "stored",
      file: {
        clientId,
        id,
        kind: contents.kind,
        sizeBytes: contents.bytes.byteLength,
        reference,
      },
    };
  }
}
