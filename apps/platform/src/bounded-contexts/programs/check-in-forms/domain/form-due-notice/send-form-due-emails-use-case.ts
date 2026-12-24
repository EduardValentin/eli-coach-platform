import type { CheckInFormsPort, CoachingEndedPort } from "../check-in-form";
import type { ClockPort } from "../clock-port";

import type { ClientContactPort } from "./client-contact-port";
import type { ClientMomentsPort } from "./client-moments-port";
import type { FormDueEmailPort } from "./form-due-email-port";
import {
  type EmailFailure,
  FIRST_NOTICE_HOUR,
  type FormDueNotice,
  lastFormOf,
} from "./form-due-notice";
import type { FormDueNoticeIncidentsPort } from "./form-due-notice-incidents-port";
import type { FormDueNoticesPort } from "./form-due-notices-port";

const RETRY_AFTER_MS = 30 * 60 * 1000;

/** The email service drops a repeated email only within 24 hours. */
const GIVE_UP_AFTER_MS = 23 * 60 * 60 * 1000;

type SendFormDueEmailsUseCaseOptions = {
  formDueNoticesPort: Omit<FormDueNoticesPort, "save">;
  formDueEmailPort: FormDueEmailPort;
  clientContactPort: ClientContactPort;
  clientMomentsPort: ClientMomentsPort;
  checkInFormsPort: Pick<CheckInFormsPort, "listSent">;
  coachingEndedPort: CoachingEndedPort;
  formDueNoticeIncidentsPort: Pick<
    FormDueNoticeIncidentsPort,
    "emailAttemptFailed" | "emailGivenUp"
  >;
  clockPort: ClockPort;
};

type Readiness = "ready" | "too-early" | "not-needed" | UnreadableClient;

type UnreadableClient = { failure: "no-contact" } | { cause: unknown };

/**
 * Sends the email of every notice still waiting for one. An attempt is claimed
 * before it is made, so one that ends without a recorded outcome is tried
 * again like a failed one. A client who cannot be read costs an attempt too,
 * so her notice is retried and given up like any other.
 */
export class SendFormDueEmailsUseCase {
  constructor(private readonly options: SendFormDueEmailsUseCaseOptions) {}

  async execute(): Promise<void> {
    const notices = await this.options.formDueNoticesPort.listWaiting({
      lastAttemptUntil: this.retryableUntil(this.options.clockPort.now()),
    });

    for (const notice of notices) {
      try {
        await this.settle(notice);
      } catch (cause) {
        await this.recordThrown(notice, cause);
      }
    }
  }

  private async settle(notice: FormDueNotice): Promise<void> {
    const now = this.options.clockPort.now();
    if (this.isPastRetrying(notice, now)) {
      await this.giveUp(notice);
      return;
    }

    const readiness = await this.readinessOf(notice, now);
    if (readiness === "too-early") {
      return;
    }
    if (readiness === "not-needed") {
      await this.options.formDueNoticesPort.close({
        noticeId: notice.id,
        status: "not-needed",
      });
      return;
    }

    const claim = await this.options.formDueNoticesPort.claimAttempt({
      noticeId: notice.id,
      lastAttemptUntil: this.retryableUntil(now),
      at: now,
    });
    if (claim === "claimed") {
      await this.attempt(notice, readiness);
    }
  }

  private async readinessOf(
    notice: FormDueNotice,
    now: Date,
  ): Promise<Readiness> {
    try {
      if (!(await this.isStillWanted(notice))) {
        return "not-needed";
      }

      const clock = await this.options.clientMomentsPort.clockOf(
        notice.clientId,
      );
      if (clock === null) {
        return { failure: "no-contact" };
      }

      return clock.read(now).hour >= FIRST_NOTICE_HOUR ? "ready" : "too-early";
    } catch (cause) {
      return { cause };
    }
  }

  private async attempt(
    notice: FormDueNotice,
    readiness: "ready" | UnreadableClient,
  ): Promise<void> {
    if (readiness !== "ready" && "cause" in readiness) {
      throw readiness.cause;
    }

    const outcome =
      readiness === "ready" ? await this.send(notice) : readiness.failure;
    if (outcome === "sent") {
      await this.options.formDueNoticesPort.recordSent(notice.id);
      return;
    }

    this.options.formDueNoticeIncidentsPort.emailAttemptFailed({
      clientId: notice.clientId,
      noticeId: notice.id,
      failure: outcome,
    });
    await this.options.formDueNoticesPort.recordAttemptFailure({
      noticeId: notice.id,
      failure: outcome,
    });
  }

  private async send(notice: FormDueNotice): Promise<"sent" | EmailFailure> {
    const client = await this.options.clientContactPort.contactOf(
      notice.clientId,
    );
    if (client === null) {
      return "no-contact";
    }

    return this.options.formDueEmailPort.formDue({
      noticeId: notice.id,
      noticedAt: notice.noticedAt,
      client,
    });
  }

  private async recordThrown(
    notice: FormDueNotice,
    cause: unknown,
  ): Promise<void> {
    const incident = {
      clientId: notice.clientId,
      noticeId: notice.id,
      failure: "threw",
    } as const;
    this.options.formDueNoticeIncidentsPort.emailAttemptFailed({
      ...incident,
      cause,
    });

    try {
      await this.options.formDueNoticesPort.recordAttemptFailure({
        noticeId: notice.id,
        failure: "threw",
      });
    } catch (recordingCause) {
      this.options.formDueNoticeIncidentsPort.emailAttemptFailed({
        ...incident,
        cause: recordingCause,
      });
    }
  }

  private async giveUp(notice: FormDueNotice): Promise<void> {
    await this.options.formDueNoticesPort.close({
      noticeId: notice.id,
      status: "failed",
    });
    this.options.formDueNoticeIncidentsPort.emailGivenUp({
      clientId: notice.clientId,
      noticeId: notice.id,
      attempts: notice.emailAttempts,
    });
  }

  private async isStillWanted(notice: FormDueNotice): Promise<boolean> {
    const sentForms = await this.options.checkInFormsPort.listSent(
      notice.clientId,
    );
    if ((lastFormOf(sentForms)?.id ?? null) !== notice.lastFormId) {
      return false;
    }

    return !(await this.options.coachingEndedPort.hasEnded(notice.clientId));
  }

  private isPastRetrying(
    { emailFirstAttemptAt }: FormDueNotice,
    now: Date,
  ): boolean {
    return (
      emailFirstAttemptAt !== null &&
      now.getTime() - emailFirstAttemptAt.getTime() >= GIVE_UP_AFTER_MS
    );
  }

  private retryableUntil(now: Date): Date {
    return new Date(now.getTime() - RETRY_AFTER_MS);
  }
}
