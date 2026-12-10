import { joinBasePath } from "~/shared/http/base-path";
import type { ProductEmailPort } from "~/shared/email/index.server";

import type {
  ProgramNoticeDelivery,
  ProgramNotificationsPort,
  ProgramPublishedNotice,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";

import { createProgramPublishedEmailContent } from "./program-published-email.server";

export type EmailProgramNotificationsOptions = {
  appBasePath: string;
  contactEmail: string;
  publicAppUrl: string;
};

export class EmailProgramNotificationsAdapter implements ProgramNotificationsPort {
  constructor(
    private readonly productEmailPort: ProductEmailPort,
    private readonly options: EmailProgramNotificationsOptions,
  ) {}

  async programPublished(
    notice: ProgramPublishedNotice,
  ): Promise<ProgramNoticeDelivery> {
    const content = createProgramPublishedEmailContent({
      clientFirstName: notice.client.firstName,
      contactEmail: this.options.contactEmail,
      currentYear: notice.publishedAt.getUTCFullYear(),
      programUrl: this.programUrl(),
      publication: notice.publication,
    });
    const result = await this.productEmailPort.send({
      html: content.html,
      idempotencyKey: `program-publication:${notice.programId}:${notice.versionNumber}`,
      replyTo: this.options.contactEmail,
      subject: content.subject,
      text: content.text,
      to: notice.client.email,
    });

    return result.kind === "sent" ? "sent" : result.kind;
  }

  private programUrl(): string {
    return new URL(
      joinBasePath(this.options.appBasePath, CLIENT_PROGRAM_PATH),
      this.options.publicAppUrl,
    ).toString();
  }
}
