export interface FormDueEmailPort {
  /** Emails her about a due form. A repeat for one notice is the same email. */
  formDue(notice: {
    noticeId: string;
    noticedAt: Date;
    client: { firstName: string; email: string };
  }): Promise<"sent" | "rejected" | "unconfirmed" | "timed-out">;
}
