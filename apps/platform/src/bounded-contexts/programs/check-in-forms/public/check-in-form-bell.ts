import { z } from "zod";

export const CHECK_IN_FORM_BELL_KINDS = {
  due: "check-in-form.due",
  sent: "check-in-form.sent",
} as const;

export function checkInFormDueOnceKey(due: {
  clientId: string;
  lastFormId: string | null;
}): string {
  return `check-in-form:${due.clientId}:after:${due.lastFormId ?? "none"}:due`;
}

export function checkInFormSentOnceKey(formId: string): string {
  return `check-in-form:${formId}:sent`;
}

export const checkInFormSentFactsSchema = z.object({
  formId: z.string().min(1),
  clientId: z.string().min(1),
  clientName: z.string(),
  pain: z.enum(["reported", "none"]),
});
