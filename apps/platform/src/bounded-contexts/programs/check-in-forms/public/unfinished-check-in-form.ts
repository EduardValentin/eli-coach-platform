import { z } from "zod";

import { answersSchema, checkInFormIdSchema } from "./check-in-form-submission";

export const keepUnfinishedCheckInFormRequestSchema = z.object({
  sendId: checkInFormIdSchema,
  answers: answersSchema,
});

export const unfinishedFormRefusedSchema = z.object({
  status: z.enum(["already-sent", "unavailable"]),
});
