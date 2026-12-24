import type { FormDueNotice } from "./form-due-notice";

export interface FormDueNoticesPort {
  /** Saves her notice unless one is saved for the same client and last form. */
  save(
    notice: Pick<FormDueNotice, "clientId" | "lastFormId" | "noticedAt">,
  ): Promise<"saved" | "already-saved">;
}
