import type { CheckInFormsPort, CoachingEndedPort } from "../check-in-form";
import type { ClockPort } from "../clock-port";

// Past the form-due notice's entry, which imports this concept's: a cycle.
import type { ClientContactPort } from "../form-due-notice/client-contact-port";
import type { ClientMomentsPort } from "../form-due-notice/client-moments-port";
import {
  FIRST_NOTICE_HOUR,
  lastFormOf,
} from "../form-due-notice/form-due-notice";

import type { EmailFailure, NoticeEmail } from "./notice-email";
import type { NoticeEmailDeliveryPort } from "./notice-email-delivery-port";
import type { NoticeEmailIncidentsPort } from "./notice-email-incidents-port";
import type { NoticeEmailsPort } from "./notice-emails-port";

const RETRY_AFTER_MS = 30 * 60 * 1000;

/** The email service drops a repeated email only within 24 hours. */
const GIVE_UP_AFTER_MS = 23 * 60 * 60 * 1000;

type SendNoticeEmailsUseCaseOptions<E extends NoticeEmail> = {
  noticeEmailsPort: NoticeEmailsPort<E>;
  noticeEmailDeliveryPort: NoticeEmailDeliveryPort<E>;
  noticeEmailIncidentsPort: NoticeEmailIncidentsPort;
  clientContactPort: ClientContactPort;
  clientMomentsPort: ClientMomentsPort;
  checkInFormsPort: Pick<CheckInFormsPort, "listSent">;
  coachingEndedPort: CoachingEndedPort;
  clockPort: ClockPort;
};

type Readiness = "ready" | "too-early" | "not-needed" | UnreadableClient;

type UnreadableClient = { failure: "no-contact" } | { cause: unknown };

/**
 * Sends every email of one kind, a notice's or a reminder's, that still waits.
 * An attempt is claimed before it is made, so one that ends without a recorded
 * outcome is tried again like a failed one. A client who cannot be read costs
 * an attempt too, so her email is retried and given up like any other.
 */
export class SendNoticeEmailsUseCase<E extends NoticeEmail> {
  constructor(private readonly options: SendNoticeEmailsUseCaseOptions<E>) {}

  async execute(): Promise<void> {
    const emails = await this.options.noticeEmailsPort.listWaiting({
      lastAttemptUntil: this.retryableUntil(this.options.clockPort.now()),
    });

    for (const email of emails) {
      try {
        await this.settle(email);
      } catch (cause) {
        await this.recordThrown(email, cause);
      }
    }
  }

  private async settle(email: E): Promise<void> {
    const now = this.options.clockPort.now();
    if (this.isPastRetrying(email, now)) {
      await this.giveUp(email);
      return;
    }

    const readiness = await this.readinessOf(email, now);
    if (readiness === "too-early") {
      return;
    }
    if (readiness === "not-needed") {
      await this.options.noticeEmailsPort.close({
        id: email.id,
        status: "not-needed",
      });
      return;
    }

    const claim = await this.options.noticeEmailsPort.claimAttempt({
      id: email.id,
      lastAttemptUntil: this.retryableUntil(now),
      at: now,
    });
    if (claim === "claimed") {
      await this.attempt(email, readiness);
    }
  }

  private async readinessOf(email: E, now: Date): Promise<Readiness> {
    try {
      if (!(await this.isStillWanted(email))) {
        return "not-needed";
      }

      const clock = await this.options.clientMomentsPort.clockOf(
        email.clientId,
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
    email: E,
    readiness: "ready" | UnreadableClient,
  ): Promise<void> {
    if (readiness !== "ready" && "cause" in readiness) {
      throw readiness.cause;
    }

    const outcome =
      readiness === "ready" ? await this.send(email) : readiness.failure;
    if (outcome === "sent") {
      await this.options.noticeEmailsPort.recordSent(email.id);
      return;
    }

    this.options.noticeEmailIncidentsPort.emailAttemptFailed({
      clientId: email.clientId,
      id: email.id,
      failure: outcome,
    });
    await this.options.noticeEmailsPort.recordAttemptFailure({
      id: email.id,
      failure: outcome,
    });
  }

  private async send(email: E): Promise<"sent" | EmailFailure> {
    const client = await this.options.clientContactPort.contactOf(
      email.clientId,
    );
    if (client === null) {
      return "no-contact";
    }

    return this.options.noticeEmailDeliveryPort.deliver({ email, client });
  }

  private async recordThrown(email: E, cause: unknown): Promise<void> {
    const incident = {
      clientId: email.clientId,
      id: email.id,
      failure: "threw",
    } as const;
    this.options.noticeEmailIncidentsPort.emailAttemptFailed({
      ...incident,
      cause,
    });

    try {
      await this.options.noticeEmailsPort.recordAttemptFailure({
        id: email.id,
        failure: "threw",
      });
    } catch (recordingCause) {
      this.options.noticeEmailIncidentsPort.emailAttemptFailed({
        ...incident,
        cause: recordingCause,
      });
    }
  }

  private async giveUp(email: E): Promise<void> {
    await this.options.noticeEmailsPort.close({
      id: email.id,
      status: "failed",
    });
    this.options.noticeEmailIncidentsPort.emailGivenUp({
      clientId: email.clientId,
      id: email.id,
      attempts: email.emailAttempts,
    });
  }

  private async isStillWanted(email: E): Promise<boolean> {
    const sentForms = await this.options.checkInFormsPort.listSent(
      email.clientId,
    );
    if ((lastFormOf(sentForms)?.id ?? null) !== email.lastFormId) {
      return false;
    }

    return !(await this.options.coachingEndedPort.hasEnded(email.clientId));
  }

  private isPastRetrying({ emailFirstAttemptAt }: E, now: Date): boolean {
    return (
      emailFirstAttemptAt !== null &&
      now.getTime() - emailFirstAttemptAt.getTime() >= GIVE_UP_AFTER_MS
    );
  }

  private retryableUntil(now: Date): Date {
    return new Date(now.getTime() - RETRY_AFTER_MS);
  }
}
