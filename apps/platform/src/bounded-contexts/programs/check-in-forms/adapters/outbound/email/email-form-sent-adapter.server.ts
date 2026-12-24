import { appAddressAt } from "~/shared/http/base-path";
import type { ProductEmailPort } from "~/shared/email/index.server";
import { formatDayFirstDate } from "~/shared/time-format/call-moment";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type {
  FormSentEmailDelivery,
  FormSentEmailPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/form-sent-notice";
import { coachCheckInFormPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";

import {
  FormSentEmail,
  formSentSubject,
  formSentText,
  type FormSentEmailProps,
} from "./form-sent-email.server";

const ANSWER_WITHIN_MS = 10_000;

type EmailFormSentOptions = {
  appBasePath: string;
  coachEmail: string;
  publicAppUrl: string;
};

type FormSentEmailNotice = Parameters<FormSentEmailPort["formSent"]>[0];

export class EmailFormSentAdapter implements FormSentEmailPort {
  constructor(
    private readonly productEmailPort: ProductEmailPort,
    private readonly options: EmailFormSentOptions,
  ) {}

  async formSent(notice: FormSentEmailNotice): Promise<FormSentEmailDelivery> {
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
    notice: FormSentEmailNotice,
  ): Promise<FormSentEmailDelivery> {
    const props: FormSentEmailProps = {
      clientName: notice.clientName,
      pain: notice.pain,
      when: formatDayFirstDate(notice.sentAt, notice.coachTimeZone),
      formUrl: appAddressAt(this.options, coachCheckInFormPath(notice)),
      currentYear: notice.sentAt.getUTCFullYear(),
    };
    const result = await this.productEmailPort.send({
      html: `<!doctype html>${renderToStaticMarkup(createElement(FormSentEmail, props))}`,
      idempotencyKey: `check-in-form-sent:${notice.formId}`,
      subject: formSentSubject(props),
      text: formSentText(props),
      to: this.options.coachEmail,
    });

    return result.kind;
  }
}
