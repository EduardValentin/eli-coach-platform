import type {
  AttachmentIncidentsPort,
  Requester,
} from "./attachment-incidents-port";
import type { AttachmentReference } from "./check-in-form-attachment";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { CheckInFormsPort } from "./check-in-forms-port";
import type { ClockPort } from "../clock-port";
import type { OwnClientPort } from "./own-client-port";
import type { UnfinishedCheckInFormsPort } from "./unfinished-check-in-forms-port";

export type RemoveCheckInFormAttachmentResult =
  /** The file is for the caller to delete once the unit of work commits. */
  | { status: "removed"; file: AttachmentReference }
  | { status: "not-found" }
  | { status: "sent" };

type RemoveCheckInFormAttachmentCommand = {
  attachmentId: string;
  requester: Requester;
};

type RemoveCheckInFormAttachmentUseCaseOptions = {
  ownClientPort: OwnClientPort;
  checkInFormsPort: Pick<CheckInFormsPort, "listSentLocked">;
  checkInFormAttachmentsPort: Pick<
    CheckInFormAttachmentsPort,
    "findById" | "removeUnsent"
  >;
  unfinishedCheckInFormsPort: Pick<UnfinishedCheckInFormsPort, "noteChange">;
  attachmentIncidentsPort: AttachmentIncidentsPort;
  clockPort: ClockPort;
};

export class RemoveCheckInFormAttachmentUseCase {
  constructor(
    private readonly options: RemoveCheckInFormAttachmentUseCaseOptions,
  ) {}

  async execute(
    command: RemoveCheckInFormAttachmentCommand,
  ): Promise<RemoveCheckInFormAttachmentResult> {
    const clientId =
      command.requester.role === "CLIENT"
        ? await this.options.ownClientPort.clientIdOf(
            command.requester.authSubjectId,
          )
        : null;
    if (clientId !== null) {
      await this.options.checkInFormsPort.listSentLocked(clientId);
    }

    const attachment = await this.options.checkInFormAttachmentsPort.findById(
      command.attachmentId,
    );
    if (attachment === null) {
      return { status: "not-found" };
    }

    const now = this.options.clockPort.now();
    const standing = attachment.standingFor({ clientId, now });
    if (standing === "refused") {
      this.options.attachmentIncidentsPort.attachmentAccessRefused({
        requesterRole: command.requester.role,
        attachmentId: command.attachmentId,
      });
    }
    if (standing !== "visible") {
      return { status: "not-found" };
    }
    if (attachment.isSent()) {
      return { status: "sent" };
    }

    const removal = await this.options.checkInFormAttachmentsPort.removeUnsent(
      command.attachmentId,
    );
    if (removal !== "removed") {
      return { status: "not-found" };
    }

    const { clientId: ownerId, sendId, reference } = attachment.toSnapshot();
    // A file left from a sent form has an older send identity, which would replace her current one.
    if (attachment.isKeptWithUnfinishedForm()) {
      await this.options.unfinishedCheckInFormsPort.noteChange({
        clientId: ownerId,
        sendId,
        at: now,
      });
    }

    return { status: "removed", file: reference };
  }
}
