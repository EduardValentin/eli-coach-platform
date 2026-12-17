import { appAddressAt } from "~/shared/http/base-path";
import type { ClockPort } from "~/bounded-contexts/sales/subscriptions/domain/clock-port";
import type {
  SubscriptionsNotificationsPort,
  PaymentLinkMessage,
} from "~/bounded-contexts/sales/subscriptions/domain/payment-link";
import type { ProductEmailPort } from "~/shared/email/index.server";

import { selectBundlePath } from "~/bounded-contexts/sales/subscriptions/public/paths";

import { createPaymentLinkEmailContent } from "./payment-link-email.server";

export type EmailSubscriptionsNotificationsOptions = {
  appBasePath: string;
  clockPort: ClockPort;
  contactEmail: string;
  publicAppUrl: string;
};

const TERMS_PATH = "/terms";

export class EmailSubscriptionsNotificationsAdapter implements SubscriptionsNotificationsPort {
  constructor(
    private readonly productEmailPort: ProductEmailPort,
    private readonly options: EmailSubscriptionsNotificationsOptions,
  ) {}

  async sendPaymentLink(
    message: PaymentLinkMessage,
  ): Promise<"sent" | "failed"> {
    const content = createPaymentLinkEmailContent({
      chooseUrl: appAddressAt(
        this.options,
        selectBundlePath({ token: message.rawToken }),
      ),
      contactEmail: this.options.contactEmail,
      currentYear: this.options.clockPort.now().getUTCFullYear(),
      firstName: message.call.firstName,
      termsUrl: appAddressAt(this.options, TERMS_PATH),
      tier: message.tier,
    });
    const result = await this.productEmailPort.send({
      html: content.html,
      idempotencyKey: `payment-link:${message.paymentLinkId}`,
      replyTo: this.options.contactEmail,
      subject: content.subject,
      text: content.text,
      to: message.call.visitorEmail,
    });

    return result.kind === "rejected" ? "failed" : "sent";
  }
}
