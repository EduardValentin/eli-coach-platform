import { z } from "zod";

import type {
  AttachmentKind,
  AttachmentRefusal,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";

export {
  ACCEPTED_ATTACHMENT_TYPES,
  type AttachmentKind,
  type AttachmentRefusal,
  type AttachmentsProblem,
  CheckInFormAttachment,
  MAX_ATTACHMENTS_PER_FORM,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";

export const ATTACHMENT_UPLOAD_PARTS = {
  file: "file",
  attachmentId: "attachmentId",
  sendId: "sendId",
} as const;

const attachmentKindSchema = z.enum([
  "image",
  "pdf",
]) satisfies z.ZodType<AttachmentKind>;

const attachmentRefusalSchema = z.enum([
  "wrong-kind",
  "too-large",
  "unreadable",
  "too-many",
  "already-sent",
  "no-program",
  "coaching-ended",
]) satisfies z.ZodType<AttachmentRefusal>;

export const attachmentAddedSchema = z.object({
  status: z.literal("added"),
  attachment: z.object({
    id: z.uuid(),
    kind: attachmentKindSchema,
    name: z.string(),
    sizeBytes: z.number().int().positive(),
  }),
});

export const attachmentRefusedSchema = z.object({
  status: z.literal("refused"),
  refusal: attachmentRefusalSchema,
});

/** One answer for an attachment that is not there and one that is not hers. */
export const attachmentNotFoundSchema = z.object({
  status: z.literal("not-found"),
});
