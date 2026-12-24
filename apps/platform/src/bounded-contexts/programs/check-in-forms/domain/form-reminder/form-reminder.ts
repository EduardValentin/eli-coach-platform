import type { CalendarDay } from "../check-in-form";
import type { NoticeEmail } from "../notice-email";

const DAYS_UNTIL_REMINDER = 2;

export type FormReminder = NoticeEmail & { noticeId: string; remindedAt: Date };

/** True from the second calendar day after the day she was told. */
export function isReminderDayReached({
  noticedOn,
  today,
}: {
  noticedOn: CalendarDay;
  today: CalendarDay;
}): boolean {
  return noticedOn.daysUntil(today) >= DAYS_UNTIL_REMINDER;
}
