import type { FirstFormSend } from "../check-in-form";

import type { ClientNamePort } from "./client-name-port";
import type { CoachTimeZonePort } from "./coach-time-zone-port";
import type { FormSentBellPort } from "./form-sent-bell-port";
import type { FormSentEmailPort } from "./form-sent-email-port";
import type { FormSentNotice } from "./form-sent-notice";
import type {
  FormSentNoticeFailure,
  FormSentNoticeIncidentsPort,
} from "./form-sent-notice-incidents-port";

type TellCoachFormSentUseCaseOptions = {
  clientNamePort: ClientNamePort;
  coachTimeZonePort: CoachTimeZonePort;
  formSentEmailPort: FormSentEmailPort;
  formSentBellPort: FormSentBellPort;
  formSentNoticeIncidentsPort: FormSentNoticeIncidentsPort;
};

/**
 * Tells the coach of a form that is already sent, by email and in her bell.
 * Each is on its own: a failure is reported, never thrown, and never stops the
 * other, so the telling cannot undo her send.
 */
export class TellCoachFormSentUseCase {
  constructor(private readonly options: TellCoachFormSentUseCaseOptions) {}

  async execute(sent: FirstFormSend): Promise<void> {
    const clientName = await this.clientNameOf(sent.clientId);
    if (clientName === null) {
      this.report(sent, "email", "client-unreadable");
      this.report(sent, "bell", "client-unreadable");
      return;
    }

    const notice = { ...sent, clientName };
    await Promise.allSettled([this.email(notice), this.recordInBell(notice)]);
  }

  private async clientNameOf(clientId: string): Promise<string | null> {
    try {
      return await this.options.clientNamePort.fullNameOf(clientId);
    } catch {
      return null;
    }
  }

  private async email(notice: FormSentNotice): Promise<void> {
    const coachTimeZone = await this.coachTimeZone();
    if (coachTimeZone === null) {
      this.report(notice, "email", "time-zone-unreadable");
      return;
    }

    try {
      const delivery = await this.options.formSentEmailPort.formSent({
        ...notice,
        coachTimeZone,
      });
      if (delivery !== "sent") {
        this.report(notice, "email", delivery);
      }
    } catch {
      this.report(notice, "email", "threw");
    }
  }

  private async coachTimeZone(): Promise<string | null> {
    try {
      return await this.options.coachTimeZonePort.read();
    } catch {
      return null;
    }
  }

  private async recordInBell(notice: FormSentNotice): Promise<void> {
    try {
      await this.options.formSentBellPort.record(notice);
    } catch {
      this.report(notice, "bell", "threw");
    }
  }

  private report(
    { formId, clientId }: FirstFormSend,
    channel: FormSentNoticeFailure["channel"],
    reason: FormSentNoticeFailure["reason"],
  ): void {
    try {
      this.options.formSentNoticeIncidentsPort.formSentNoticeFailed({
        formId,
        clientId,
        channel,
        reason,
      });
    } catch {
      // Her form is already sent: a failed report must not fail her send.
    }
  }
}
