import { z } from "zod";

export const promoSignupStatusSchema = z.enum([
  "reduced-price",
  "regular-price",
  "not-confirmed",
]);

export const promoSignupRowSchema = z.object({
  id: z.number().int(),
  email: z.string(),
  promo: z.object({ id: z.string(), name: z.string() }),
  signedUpAt: z.iso.datetime(),
  status: promoSignupStatusSchema,
});

export const promoSignupRosterSchema = z.object({
  signups: z.array(promoSignupRowSchema).nullable(),
});

export type PromoSignupRow = z.infer<typeof promoSignupRowSchema>;
export type PromoSignupRoster = z.infer<typeof promoSignupRosterSchema>;
export type PromoSignupStatus = z.infer<typeof promoSignupStatusSchema>;
