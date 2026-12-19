import type { ActionFunctionArgs } from "react-router";
import { z } from "zod";

import { accessContext } from "~/bounded-contexts/access/public/session";
import {
  type AttachmentRefusal,
  type DiscardCheckInFormAttachmentFilesUseCase,
  MAX_ATTACHMENT_BYTES,
  type RecordCheckInFormAttachmentResult,
  type RecordCheckInFormAttachmentUseCase,
  type StoreCheckInFormAttachmentFileResult,
  type StoreCheckInFormAttachmentFileUseCase,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import {
  ATTACHMENT_UPLOAD_PARTS,
  attachmentAddedSchema,
  attachmentRefusedSchema,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-attachments";
import { readFormDataRequestBody } from "~/shared/http/index.server";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type CheckInFormAttachmentsControllerOptions = {
  storeCheckInFormAttachmentFileUseCase: StoreCheckInFormAttachmentFileUseCase;
  recordCheckInFormAttachmentUseCase: RecordCheckInFormAttachmentUseCase;
  discardCheckInFormAttachmentFilesUseCase: DiscardCheckInFormAttachmentFilesUseCase;
  unitOfWork: UnitOfWork;
};

type ReceivedAttachment = { sendId: string; file: File };

type StoredFile = Extract<
  StoreCheckInFormAttachmentFileResult,
  { status: "stored" }
>["file"];

const MULTIPART_ALLOWANCE_BYTES = 64 * 1024;

const REFUSAL_STATUSES: Record<AttachmentRefusal, number> = {
  "wrong-kind": 422,
  unreadable: 422,
  "too-large": 413,
  "too-many": 409,
  "already-sent": 409,
  "no-program": 409,
  "coaching-ended": 403,
};

const sendIdSchema = z.uuid();

export class CheckInFormAttachmentsController {
  constructor(
    private readonly options: CheckInFormAttachmentsControllerOptions,
  ) {}

  async add(args: ActionFunctionArgs): Promise<Response> {
    const client = args.context
      .get(accessContext)
      .requirePortalAccess("CLIENT");
    const body = await readFormDataRequestBody(args.request, {
      maxBytes: MAX_ATTACHMENT_BYTES + MULTIPART_ALLOWANCE_BYTES,
    });

    if (body.status === "too_large") {
      return refusedResponse("too-large");
    }

    const received =
      body.status === "valid" ? receivedAttachmentOf(body.formData) : null;

    if (received === null) {
      return Response.json({ status: "malformed" }, { status: 400 });
    }

    const stored =
      await this.options.storeCheckInFormAttachmentFileUseCase.execute({
        authSubjectId: client.authSubjectId,
        bytes: new Uint8Array(await received.file.arrayBuffer()),
      });

    if (stored.status !== "stored") {
      return answerTo(stored);
    }

    const recorded = await this.recordedOrDiscarded(stored.file, received);

    if (recorded.status === "added") {
      await this.options.discardCheckInFormAttachmentFilesUseCase.execute(
        recorded.droppedFiles,
      );
    }

    return answerTo(recorded);
  }

  /** The stored file goes again unless its record commits. */
  private async recordedOrDiscarded(
    file: StoredFile,
    received: ReceivedAttachment,
  ): Promise<RecordCheckInFormAttachmentResult> {
    const discardStoredFile = () =>
      this.options.discardCheckInFormAttachmentFilesUseCase.execute([
        file.reference,
      ]);

    try {
      const recorded = await this.options.unitOfWork(() =>
        this.options.recordCheckInFormAttachmentUseCase.execute({
          sendId: received.sendId,
          givenName: received.file.name,
          file,
        }),
      );
      if (recorded.status === "refused") {
        await discardStoredFile();
      }

      return recorded;
    } catch (error) {
      await discardStoredFile();
      throw error;
    }
  }
}

function receivedAttachmentOf(formData: FormData): ReceivedAttachment | null {
  const file = formData.get(ATTACHMENT_UPLOAD_PARTS.file);
  const sendId = sendIdSchema.safeParse(
    formData.get(ATTACHMENT_UPLOAD_PARTS.sendId),
  );

  return file instanceof File && sendId.success
    ? { sendId: sendId.data, file }
    : null;
}

function answerTo(
  result:
    | Exclude<StoreCheckInFormAttachmentFileResult, { status: "stored" }>
    | RecordCheckInFormAttachmentResult,
): Response {
  switch (result.status) {
    case "added":
      return Response.json(
        attachmentAddedSchema.parse({
          status: "added",
          attachment: result.attachment,
        }),
        { status: 201 },
      );
    case "refused":
      return refusedResponse(result.refusal);
    case "no-client":
      return Response.json({ status: "forbidden" }, { status: 403 });
  }
}

function refusedResponse(refusal: AttachmentRefusal): Response {
  return Response.json(
    attachmentRefusedSchema.parse({ status: "refused", refusal }),
    { status: REFUSAL_STATUSES[refusal] },
  );
}
