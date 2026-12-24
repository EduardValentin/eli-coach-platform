import { appAddressAt } from "~/shared/http/base-path";
import type { ProductEmailPort } from "~/shared/email/index.server";

import type { FormDueEmailPort } from "~/bounded-contexts/programs/check-in-forms/domain/form-due-notice";
import { CLIENT_CHECK_IN_FORM_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";

import { createFormDueEmailContent } from "./form-due-email.server";

const ANSWER_WITHIN_MS = 10_000;

type EmailFormDueOptions = {
  appBasePath: string;
  contactEmail: string;
  publicAppUrl: string;
};

type FormDueDelivery = Awaited<ReturnType<FormDueEmailPort["formDue"]>>;

export class EmailFormDueAdapter implements FormDueEmailPort {
  constructor(
    private readonly productEmailPort: ProductEmailPort,
    private readonly options: EmailFormDueOptions,
  ) {}

  async formDue(
    notice: Parameters<FormDueEmailPort["formDue"]>[0],
  ): Promise<FormDueDelivery> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<"timed-out">((resolve) => {
      timer = setTimeout(() => resolve("timed-out"), ANSWER_WITHIN_MS);
    });

    try {
      return await Promise.race([this.send(notice), deadline]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async send(
    notice: Parameters<FormDueEmailPort["formDue"]>[0],
  ): Promise<FormDueDelivery> {
    const content = createFormDueEmailContent({
      clientFirstName: notice.client.firstName,
      contactEmail: this.options.contactEmail,
      currentYear: notice.noticedAt.getUTCFullYear(),
      formUrl: appAddressAt(this.options, CLIENT_CHECK_IN_FORM_PATH),
    });
    const result = await this.productEmailPort.send({
      html: content.html,
      idempotencyKey: `check-in-form-due:${notice.noticeId}`,
      replyTo: this.options.contactEmail,
      subject: content.subject,
      text: content.text,
      to: notice.client.email,
    });

    return result.kind;
  }
}
