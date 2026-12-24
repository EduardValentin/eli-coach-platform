type DueForm = { clientId: string; lastFormId: string | null };

export const CHECK_IN_FORM_BELL_KINDS = {
  due: "check-in-form.due",
  reminder: "check-in-form.reminder",
} as const;

export function checkInFormDueOnceKey(due: DueForm): string {
  return `${dueFormKey(due)}:due`;
}

export function checkInFormReminderOnceKey(due: DueForm): string {
  return `${dueFormKey(due)}:reminder`;
}

function dueFormKey({ clientId, lastFormId }: DueForm): string {
  return `check-in-form:${clientId}:after:${lastFormId ?? "none"}`;
}
