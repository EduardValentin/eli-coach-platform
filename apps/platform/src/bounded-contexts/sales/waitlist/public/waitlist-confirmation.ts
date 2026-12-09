import { z } from "zod";

const CONFIRMATION_TOKEN_MAX_LENGTH = 256;

export const waitlistConfirmationRequestSchema = z.object({
  token: z.string().min(1).max(CONFIRMATION_TOKEN_MAX_LENGTH),
});

export const waitlistConfirmationResolutionSchema = z.object({
  state: z.enum(["ready", "reserved", "regular", "invalid"]),
});

export const waitlistConfirmationSchema = z.object({
  state: z.enum(["reserved", "regular", "invalid"]),
});

export type WaitlistConfirmation = z.infer<typeof waitlistConfirmationSchema>;

export const waitlistConfirmationErrorSchema = z.object({
  error: z.object({
    code: z.literal("server_error"),
    message: z.string().min(1),
  }),
});
