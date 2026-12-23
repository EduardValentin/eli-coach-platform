import { z } from "zod";

import type { CheckInFormDraft } from "./check-in-form-answers";
import type { AttachmentKind } from "./check-in-form-attachments";
import { answersSchema, checkInFormIdSchema } from "./check-in-form-submission";
import type { OwnCheckInFormView } from "./own-check-in-form";

export type KeptFileView = {
  id: string;
  kind: AttachmentKind;
  name: string;
  sizeBytes: number;
};

export type OwnCheckInFormPageView = {
  form: OwnCheckInFormView;
  /** Null when she has no form. */
  sendId: string | null;
  unfinished: { answers: CheckInFormDraft; files: KeptFileView[] } | null;
};

export const keepUnfinishedCheckInFormRequestSchema = z.object({
  sendId: checkInFormIdSchema,
  answers: answersSchema,
});

export const unfinishedFormRefusedSchema = z.object({
  status: z.enum(["already-sent", "unavailable"]),
});
