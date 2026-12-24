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

import { answerWithinDeadline } from "./answer-within-deadline.server";
import {
  FormSentEmail,
  formSentSubject,
  formSentText,
  type FormSentEmailProps,
} from "./form-sent-email.server";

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
    return answerWithinDeadline(() => this.send(notice));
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
      replyTo: null,
      subject: formSentSubject(props),
      text: formSentText(props),
      to: this.options.coachEmail,
    });

    return result.kind;
  }
}
