import type {
  AttachmentIncidentsPort,
  Requester,
} from "./attachment-incidents-port";
import type { AttachmentKind } from "./check-in-form-attachment";
import type { CheckInFormAttachmentStorePort } from "./check-in-form-attachment-store-port";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { ClockPort } from "../clock-port";
import type { OwnClientPort } from "./own-client-port";
import { visibleCheckInFormAttachment } from "./visible-check-in-form-attachment";

export type OpenCheckInFormAttachmentResult =
  | {
      status: "opened";
      kind: AttachmentKind;
      fileName: string;
      bytes: Uint8Array;
    }
  | { status: "not-found" };

type OpenCheckInFormAttachmentQuery = {
  attachmentId: string;
  requester: Requester;
};

type OpenCheckInFormAttachmentUseCaseOptions = {
  ownClientPort: OwnClientPort;
  checkInFormAttachmentsPort: Pick<CheckInFormAttachmentsPort, "findById">;
  checkInFormAttachmentStorePort: Pick<CheckInFormAttachmentStorePort, "open">;
  attachmentIncidentsPort: AttachmentIncidentsPort;
  clockPort: ClockPort;
};

export class OpenCheckInFormAttachmentUseCase {
  constructor(
    private readonly options: OpenCheckInFormAttachmentUseCaseOptions,
  ) {}

  async execute(
    query: OpenCheckInFormAttachmentQuery,
  ): Promise<OpenCheckInFormAttachmentResult> {
    const clientId =
      query.requester.role === "CLIENT"
        ? await this.options.ownClientPort.clientIdOf(
            query.requester.authSubjectId,
          )
        : null;
    const attachment = await visibleCheckInFormAttachment(
      {
        attachmentId: query.attachmentId,
        requesterRole: query.requester.role,
        clientId,
        now: this.options.clockPort.now(),
      },
      this.options,
    );
    if (attachment === null) {
      return { status: "not-found" };
    }

    const { kind, fileName, reference } = attachment.toSnapshot();
    const bytes =
      await this.options.checkInFormAttachmentStorePort.open(reference);

    return bytes === null
      ? { status: "not-found" }
      : { status: "opened", kind, fileName, bytes };
  }
}
