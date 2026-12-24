export const CHECK_IN_FORM_BELL_KINDS = {
  due: "check-in-form.due",
} as const;

export function checkInFormDueOnceKey(due: {
  clientId: string;
  lastFormId: string | null;
}): string {
  return `check-in-form:${due.clientId}:after:${due.lastFormId ?? "none"}:due`;
}
