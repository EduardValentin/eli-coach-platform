import { z } from "zod";

const AD_SOURCE_TAG_MAX_LENGTH = 255;

export const waitlistJoinRequestSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(320, "Please enter an email address under 320 characters.")
    .email("Please enter a valid email address."),
});

const adSourceTagSchema = z
  .string()
  .transform((tag) => {
    const printable = tag.replace(/\p{Cc}/gu, "").trim();

    return (
      Array.from(printable).slice(0, AD_SOURCE_TAG_MAX_LENGTH).join("") || null
    );
  })
  .nullable()
  .catch(null);

// Any visitor can put anything in a link, so an unusable tag is dropped or
// shortened and never fails the signup it came with.
export const waitlistAdSourceSchema = z.object({
  utmSource: adSourceTagSchema,
  utmMedium: adSourceTagSchema,
  utmCampaign: adSourceTagSchema,
  utmContent: adSourceTagSchema,
  utmTerm: adSourceTagSchema,
});

const waitlistOfferSchema = z.object({
  plan: z.enum(["all-bundles"]),
  campaignSlug: z.string().min(1).max(96),
});

const waitlistReducedPricingPlacesSchema = z.object({
  remaining: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
});

export const waitlistSchema = z.object({
  enabled: z.boolean(),
  offer: waitlistOfferSchema,
  reducedPricingPlaces: waitlistReducedPricingPlacesSchema.nullable(),
});

export const waitlistJoinSuccessSchema = z.object({
  success: z.literal(true),
});

const waitlistJoinErrorCodeSchema = z.enum([
  "invalid_email",
  "email_subaddress_refused",
  "email_too_long",
  "bot_verification_failed",
  "server_error",
]);

export const waitlistJoinErrorSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: waitlistJoinErrorCodeSchema,
    message: z.string().min(1),
  }),
});

export const waitlistJoinResponseSchema = z.discriminatedUnion("success", [
  waitlistJoinSuccessSchema,
  waitlistJoinErrorSchema,
]);

export type Waitlist = z.infer<typeof waitlistSchema>;
export type WaitlistJoinErrorCode = z.infer<typeof waitlistJoinErrorCodeSchema>;
export type WaitlistJoinResponse = z.infer<typeof waitlistJoinResponseSchema>;
