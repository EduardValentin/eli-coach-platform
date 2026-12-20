import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";

import { accessContext } from "~/bounded-contexts/access/public/session";
import {
  type AttachmentRefusal,
  type DiscardCheckInFormAttachmentFilesUseCase,
  type DiscardUnrecordedCheckInFormAttachmentFileUseCase,
  MAX_ATTACHMENT_BYTES,
  type OpenCheckInFormAttachmentUseCase,
  type RecordCheckInFormAttachmentResult,
  type RecordCheckInFormAttachmentUseCase,
  type RemoveCheckInFormAttachmentUseCase,
  type StoreCheckInFormAttachmentFileResult,
  type StoreCheckInFormAttachmentFileUseCase,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import {
  ATTACHMENT_UPLOAD_PARTS,
  attachmentAddedSchema,
  attachmentNotFoundSchema,
  attachmentRefusedSchema,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-attachments";
import { checkInFormIdSchema } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-submission";
import {
  createPrivateInlineFileResponse,
  createSandboxedAttachmentResponse,
  readFormDataRequestBody,
} from "~/shared/http/index.server";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type CheckInFormAttachmentsControllerOptions = {
  storeCheckInFormAttachmentFileUseCase: StoreCheckInFormAttachmentFileUseCase;
  recordCheckInFormAttachmentUseCase: RecordCheckInFormAttachmentUseCase;
  discardCheckInFormAttachmentFilesUseCase: DiscardCheckInFormAttachmentFilesUseCase;
  discardUnrecordedCheckInFormAttachmentFileUseCase: DiscardUnrecordedCheckInFormAttachmentFileUseCase;
  openCheckInFormAttachmentUseCase: OpenCheckInFormAttachmentUseCase;
  removeCheckInFormAttachmentUseCase: RemoveCheckInFormAttachmentUseCase;
  unitOfWork: UnitOfWork;
};

type ReceivedAttachment = { attachmentId: string; sendId: string; file: File };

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
        attachmentId: received.attachmentId,
        sendId: received.sendId,
        bytes: new Uint8Array(await received.file.arrayBuffer()),
      });

    if (stored.status !== "stored") {
      return answerTo(stored);
    }

    // She stopped this upload while it was stored; recording it now would hold a place she cannot see.
    if (args.request.signal.aborted) {
      await this.options.discardCheckInFormAttachmentFilesUseCase.execute([
        stored.file.reference,
      ]);

      return attachmentNotFoundResponse();
    }

    const recorded = await this.recordedOrDiscarded(stored.file, received);

    if (recorded.status === "added") {
      await this.options.discardCheckInFormAttachmentFilesUseCase.execute(
        recorded.droppedFiles,
      );
    }

    return answerTo(recorded);
  }

  async open(
    args: LoaderFunctionArgs,
    attachmentId: string | undefined,
  ): Promise<Response> {
    const account = args.context.get(accessContext).requireAccount();
    const id = checkInFormIdSchema.safeParse(attachmentId);

    if (!id.success) {
      return notFoundResponse();
    }

    const opened = await this.options.openCheckInFormAttachmentUseCase.execute({
      attachmentId: id.data,
      requester: { role: account.role, authSubjectId: account.authSubjectId },
    });

    if (opened.status === "not-found") {
      return notFoundResponse();
    }

    return opened.kind === "image"
      ? createPrivateInlineFileResponse(opened.bytes, "image/jpeg")
      : createSandboxedAttachmentResponse([opened.bytes], {
          filename: opened.fileName,
          mimeType: "application/pdf",
          sizeBytes: opened.bytes.byteLength,
        });
  }

  async remove(
    args: ActionFunctionArgs,
    attachmentId: string | undefined,
  ): Promise<Response> {
    const account = args.context.get(accessContext).requireAccount();
    const id = checkInFormIdSchema.safeParse(attachmentId);

    if (!id.success) {
      return attachmentNotFoundResponse();
    }

    const removal = await this.options.unitOfWork(() =>
      this.options.removeCheckInFormAttachmentUseCase.execute({
        attachmentId: id.data,
        requester: { role: account.role, authSubjectId: account.authSubjectId },
      }),
    );

    switch (removal.status) {
      case "removed":
        await this.options.discardCheckInFormAttachmentFilesUseCase.execute([
          removal.file,
        ]);

        return new Response(null, { status: 204 });
      case "sent":
        return Response.json({ status: "sent" }, { status: 409 });
      case "not-found":
        return attachmentNotFoundResponse();
    }
  }

  /** The stored file goes again unless its record commits. */
  private async recordedOrDiscarded(
    file: StoredFile,
    received: ReceivedAttachment,
  ): Promise<RecordCheckInFormAttachmentResult> {
    try {
      const recorded = await this.options.unitOfWork(() =>
        this.options.recordCheckInFormAttachmentUseCase.execute({
          sendId: received.sendId,
          givenName: received.file.name,
          file,
        }),
      );
      if (recorded.status === "refused") {
        await this.options.discardCheckInFormAttachmentFilesUseCase.execute([
          file.reference,
        ]);
      }

      return recorded;
    } catch (error) {
      // A unit of work can fail after its commit went through, so the record decides.
      await this.options.discardUnrecordedCheckInFormAttachmentFileUseCase.execute(
        file,
      );
      throw error;
    }
  }
}

function receivedAttachmentOf(formData: FormData): ReceivedAttachment | null {
  const file = formData.get(ATTACHMENT_UPLOAD_PARTS.file);
  const attachmentId = checkInFormIdSchema.safeParse(
    formData.get(ATTACHMENT_UPLOAD_PARTS.attachmentId),
  );
  const sendId = checkInFormIdSchema.safeParse(
    formData.get(ATTACHMENT_UPLOAD_PARTS.sendId),
  );

  return file instanceof File && attachmentId.success && sendId.success
    ? { attachmentId: attachmentId.data, sendId: sendId.data, file }
    : null;
}

function answerTo(
  result:
    | Exclude<StoreCheckInFormAttachmentFileResult, { status: "stored" }>
    | RecordCheckInFormAttachmentResult,
): Response {
  switch (result.status) {
    case "added":
    case "already-added":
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
    case "not-found":
      return attachmentNotFoundResponse();
  }
}

function refusedResponse(refusal: AttachmentRefusal): Response {
  return Response.json(
    attachmentRefusedSchema.parse({ status: "refused", refusal }),
    { status: REFUSAL_STATUSES[refusal] },
  );
}

function attachmentNotFoundResponse(): Response {
  return Response.json(
    attachmentNotFoundSchema.parse({ status: "not-found" }),
    {
      status: 404,
    },
  );
}

function notFoundResponse(): Response {
  return new Response("Not Found", { status: 404 });
}
