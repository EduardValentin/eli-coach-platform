import { z } from "zod";

import type { AttachmentsProblem } from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";

import {
  CHECK_IN_FORM_FIELDS,
  type CheckInFormDraft,
} from "./check-in-form-answers";
import type { NextSendView } from "./own-check-in-form";

const TIME_ZONE_MAX_LENGTH = 64;
const LISTED_ATTACHMENTS_MAX = 64;

/** Postgres answers ids in lower case, so every spelling of one id is compared as that one. */
export const checkInFormIdSchema = z.uuid().transform((id) => id.toLowerCase());

const numberAnswerSchema = z.number().nullable().catch(null);
const textAnswerSchema = z.string().catch("");

export const answersSchema = z.object({
  overallFeeling: numberAnswerSchema,
  energy: numberAnswerSchema,
  sleep: numberAnswerSchema,
  sessionsDone: numberAnswerSchema,
  wentWell: textAnswerSchema,
  wasHard: textAnswerSchema,
  pain: z.boolean().nullable().catch(null),
  painWhere: textAnswerSchema,
  painWhen: textAnswerSchema,
  nutritionEase: numberAnswerSchema,
  nutritionComment: textAnswerSchema,
  anythingElse: textAnswerSchema,
}) satisfies z.ZodType<CheckInFormDraft>;

export const sendCheckInFormRequestSchema = z.object({
  sendId: checkInFormIdSchema,
  timeZone: z
    .string()
    .max(TIME_ZONE_MAX_LENGTH)
    .nullish()
    .catch(null)
    .transform((timeZone) => timeZone ?? null),
  answers: answersSchema,
  attachments: z
    .array(checkInFormIdSchema)
    .max(LISTED_ATTACHMENTS_MAX)
    .default([]),
});

const nextSendViewSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("weekly-call"), at: z.iso.datetime() }),
  z.object({ kind: z.literal("plan-week"), day: z.iso.date() }),
]) satisfies z.ZodType<NextSendView>;

export const checkInFormSentSchema = z.object({ status: z.literal("sent") });

const attachmentsProblemSchema = z.discriminatedUnion("reason", [
  z.object({ reason: z.literal("too-many") }),
  z.object({ reason: z.literal("repeated") }),
  z.object({ reason: z.literal("gone"), attachmentIds: z.array(z.uuid()) }),
]) satisfies z.ZodType<AttachmentsProblem>;

export const checkInFormProblemsSchema = z.object({
  status: z.literal("invalid"),
  problems: z.array(
    z.object({ field: z.enum(CHECK_IN_FORM_FIELDS), message: z.string() }),
  ),
  attachmentsProblem: attachmentsProblemSchema.nullable().default(null),
});

export const checkInFormAlreadySentSchema = z.object({
  status: z.literal("already-sent"),
  nextSend: nextSendViewSchema.nullable(),
});
