import { z } from "zod";

// The value goes into a response header as it is, so nothing but a scheme, a
// host and a port is accepted.
const ORIGIN_PATTERN = /^https?:\/\/[A-Za-z0-9.-]+(?::\d+)?$/;

export const visitorAnalyticsShape = {
  VISITOR_ANALYTICS_WEBSITE_ID: z
    .union([z.literal("").transform(() => undefined), z.uuid()], {
      error: "VISITOR_ANALYTICS_WEBSITE_ID must be a UUID.",
    })
    .optional(),
  VISITOR_ANALYTICS_DASHBOARD_ORIGIN: z
    .string()
    .refine((value) => value === "" || isOrigin(value), {
      error:
        "VISITOR_ANALYTICS_DASHBOARD_ORIGIN must be an origin such as http://host:3001.",
    })
    .transform((value) => (value === "" ? undefined : value))
    .optional(),
};

function isOrigin(value: string): boolean {
  return ORIGIN_PATTERN.test(value) && URL.canParse(value);
}
