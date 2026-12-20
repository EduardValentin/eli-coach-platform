import type { SentCheckInFormRowView } from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";

export type SentFormMonth = {
  key: string;
  label: string;
  forms: SentCheckInFormRowView[];
};

export function groupSentFormsByMonth(
  forms: readonly SentCheckInFormRowView[],
  timeZone: string,
): SentFormMonth[] {
  const keyFormat = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    timeZone,
  });
  const labelFormat = new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone,
  });
  const months = new Map<string, SentFormMonth>();

  for (const form of forms) {
    const sentAt = new Date(form.sentAt);
    const key = keyFormat.format(sentAt);
    const month = months.get(key) ?? {
      key,
      label: labelFormat.format(sentAt),
      forms: [],
    };
    month.forms.push(form);
    months.set(key, month);
  }

  return [...months.values()];
}
