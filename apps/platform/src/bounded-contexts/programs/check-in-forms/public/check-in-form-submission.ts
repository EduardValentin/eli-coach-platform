import { z } from "zod";

import {
  CHECK_IN_FORM_FIELDS,
  type CheckInFormDraft,
} from "./check-in-form-answers";
import type { NextSendView } from "./own-check-in-form";

const TIME_ZONE_MAX_LENGTH = 64;

const numberAnswerSchema = z.number().nullable().catch(null);
const textAnswerSchema = z.string().catch("");

const answersSchema = z.object({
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
  sendId: z.uuid(),
  timeZone: z
    .string()
    .max(TIME_ZONE_MAX_LENGTH)
    .nullish()
    .catch(null)
    .transform((timeZone) => timeZone ?? null),
  answers: answersSchema,
});

const nextSendViewSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("weekly-call"), at: z.iso.datetime() }),
  z.object({ kind: z.literal("plan-week"), day: z.iso.date() }),
]) satisfies z.ZodType<NextSendView>;

export const checkInFormSentSchema = z.object({ status: z.literal("sent") });

export const checkInFormProblemsSchema = z.object({
  status: z.literal("invalid"),
  problems: z.array(
    z.object({ field: z.enum(CHECK_IN_FORM_FIELDS), message: z.string() }),
  ),
});

export const checkInFormAlreadySentSchema = z.object({
  status: z.literal("already-sent"),
  nextSend: nextSendViewSchema,
});
