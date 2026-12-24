import { z } from "zod";

export const visitorAnalyticsShape = {
  VISITOR_ANALYTICS_WEBSITE_ID: z
    .union([z.literal("").transform(() => undefined), z.uuid()], {
      error: "VISITOR_ANALYTICS_WEBSITE_ID must be a UUID.",
    })
    .optional(),
};
