import type { NoticeEmail } from "./notice-email";

export interface NoticeEmailDeliveryPort<E extends NoticeEmail> {
  /** Emails her. A repeat for one notice or reminder is the same email. */
  deliver(delivery: {
    email: E;
    client: { firstName: string; email: string };
  }): Promise<"sent" | "rejected" | "unconfirmed" | "timed-out">;
}
