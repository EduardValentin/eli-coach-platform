import { appAddressAt } from "~/shared/http/base-path";
import type { ProductEmailPort } from "~/shared/email/index.server";

import type { FormDueNotice } from "~/bounded-contexts/programs/check-in-forms/domain/form-due-notice";
import type { FormReminder } from "~/bounded-contexts/programs/check-in-forms/domain/form-reminder";
import type {
  NoticeEmail,
  NoticeEmailDeliveryPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/notice-email";
import { CLIENT_CHECK_IN_FORM_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";

import { createFormDueEmailContent } from "./form-due-email.server";
import { createFormReminderEmailContent } from "./form-reminder-email.server";

const ANSWER_WITHIN_MS = 10_000;

type EmailNoticeOptions = {
  appBasePath: string;
  contactEmail: string;
  publicAppUrl: string;
};

type NoticeEmailKind<E extends NoticeEmail> = {
  keyPrefix: string;
  /** The year the email shows, fixed so that a repeat is the same email. */
  sentIn(email: E): number;
  createContent: typeof createFormDueEmailContent;
};

type Delivery<E extends NoticeEmail> = Parameters<
  NoticeEmailDeliveryPort<E>["deliver"]
>[0];

type DeliveryOutcome = Awaited<
  ReturnType<NoticeEmailDeliveryPort<NoticeEmail>["deliver"]>
>;

export const FORM_DUE_EMAIL: NoticeEmailKind<FormDueNotice> = {
  keyPrefix: "check-in-form-due:",
  sentIn: ({ noticedAt }) => noticedAt.getUTCFullYear(),
  createContent: createFormDueEmailContent,
};

export const FORM_REMINDER_EMAIL: NoticeEmailKind<FormReminder> = {
  keyPrefix: "check-in-form-reminder:",
  sentIn: ({ remindedAt }) => remindedAt.getUTCFullYear(),
  createContent: createFormReminderEmailContent,
};

export class EmailNoticeAdapter<
  E extends NoticeEmail,
> implements NoticeEmailDeliveryPort<E> {
  constructor(
    private readonly productEmailPort: ProductEmailPort,
    private readonly options: EmailNoticeOptions,
    private readonly kind: NoticeEmailKind<E>,
  ) {}

  async deliver(delivery: Delivery<E>): Promise<DeliveryOutcome> {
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

  private async send({ email, client }: Delivery<E>): Promise<DeliveryOutcome> {
    const content = this.kind.createContent({
      clientFirstName: client.firstName,
      contactEmail: this.options.contactEmail,
      currentYear: this.kind.sentIn(email),
      formUrl: appAddressAt(this.options, CLIENT_CHECK_IN_FORM_PATH),
    });
    const result = await this.productEmailPort.send({
      html: content.html,
      idempotencyKey: `${this.kind.keyPrefix}${email.id}`,
      replyTo: this.options.contactEmail,
      subject: content.subject,
      text: content.text,
      to: client.email,
    });

    return result.kind;
  }
}
