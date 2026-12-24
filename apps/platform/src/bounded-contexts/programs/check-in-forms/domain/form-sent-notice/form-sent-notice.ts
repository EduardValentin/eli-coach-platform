import type { FirstFormSend } from "../check-in-form";

/** What the coach is told of a sent form. The name is empty when she has none to show. */
export type FormSentNotice = FirstFormSend & { clientName: string };
