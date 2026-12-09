import type { ProductEmailPort } from "~/shared/email/index.server";
import type { WaitlistEmailsPort } from "~/bounded-contexts/sales/waitlist/domain/waitlist";

import {
  EmailWaitlistEmailsAdapter,
  type EmailWaitlistEmailsOptions,
} from "./email-waitlist-emails-adapter.server";

export function createWaitlistEmailsAdapter(
  productEmailPort: ProductEmailPort,
  options: EmailWaitlistEmailsOptions,
): WaitlistEmailsPort {
  return new EmailWaitlistEmailsAdapter(productEmailPort, options);
}
