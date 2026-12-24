import { appAddressAt } from "~/shared/http/base-path";
import type { ProductEmailPort } from "~/shared/email/index.server";

import type { FormDueNotice } from "~/bounded-contexts/programs/check-in-forms/domain/form-due-notice";
import type { NoticeEmailDeliveryPort } from "~/bounded-contexts/programs/check-in-forms/domain/notice-email";
import { CLIENT_CHECK_IN_FORM_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";

import { createFormDueEmailContent } from "./form-due-email.server";

const ANSWER_WITHIN_MS = 10_000;

type EmailFormDueOptions = {
  appBasePath: string;
  contactEmail: string;
  publicAppUrl: string;
};

type FormDueDelivery = Parameters<
  NoticeEmailDeliveryPort<FormDueNotice>["deliver"]
>[0];

type DeliveryOutcome = Awaited<
  ReturnType<NoticeEmailDeliveryPort<FormDueNotice>["deliver"]>
>;

export class EmailFormDueAdapter implements NoticeEmailDeliveryPort<FormDueNotice> {
  constructor(
    private readonly productEmailPort: ProductEmailPort,
    private readonly options: EmailFormDueOptions,
  ) {}

  async deliver(delivery: FormDueDelivery): Promise<DeliveryOutcome> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<"timed-out">((resolve) => {
      timer = setTimeout(() => resolve("timed-out"), ANSWER_WITHIN_MS);
    });

    try {
      return await Promise.race([this.send(delivery), deadline]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async send({
    email: notice,
    client,
  }: FormDueDelivery): Promise<DeliveryOutcome> {
    const content = createFormDueEmailContent({
      clientFirstName: client.firstName,
      contactEmail: this.options.contactEmail,
      currentYear: notice.noticedAt.getUTCFullYear(),
      formUrl: appAddressAt(this.options, CLIENT_CHECK_IN_FORM_PATH),
    });
    const result = await this.productEmailPort.send({
      html: content.html,
      idempotencyKey: `check-in-form-due:${notice.id}`,
      replyTo: this.options.contactEmail,
      subject: content.subject,
      text: content.text,
      to: client.email,
    });

    return result.kind;
  }
}
