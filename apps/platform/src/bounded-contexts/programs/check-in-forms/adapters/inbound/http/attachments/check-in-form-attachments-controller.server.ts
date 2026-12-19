import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { z } from "zod";

import { accessContext } from "~/bounded-contexts/access/public/session";
import {
  type AttachmentRefusal,
  type DiscardCheckInFormAttachmentFilesUseCase,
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
  attachmentRefusedSchema,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-attachments";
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
  openCheckInFormAttachmentUseCase: OpenCheckInFormAttachmentUseCase;
  removeCheckInFormAttachmentUseCase: RemoveCheckInFormAttachmentUseCase;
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
const attachmentIdSchema = z.uuid();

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

  async open(
    args: LoaderFunctionArgs,
    attachmentId: string | undefined,
  ): Promise<Response> {
    const account = args.context.get(accessContext).requireAccount();
    const id = attachmentIdSchema.safeParse(attachmentId);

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
    const id = attachmentIdSchema.safeParse(attachmentId);

    if (!id.success) {
      return notFoundResponse();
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
        return notFoundResponse();
    }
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

function notFoundResponse(): Response {
  return new Response("Not Found", { status: 404 });
}
