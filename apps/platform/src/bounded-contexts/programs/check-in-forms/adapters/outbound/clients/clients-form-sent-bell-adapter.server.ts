import type {
  FormSentBellPort,
  FormSentNotice,
} from "~/bounded-contexts/programs/check-in-forms/domain/form-sent-notice";
import type { CoachBellFacade } from "~/bounded-contexts/clients/public/coach-bell-facade";
import {
  CHECK_IN_FORM_BELL_KINDS,
  checkInFormSentOnceKey,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-bell";

export class ClientsFormSentBellAdapter implements FormSentBellPort {
  constructor(private readonly coachBellFacade: CoachBellFacade) {}

  async record(notice: FormSentNotice): Promise<void> {
    await this.coachBellFacade.record({
      kind: CHECK_IN_FORM_BELL_KINDS.sent,
      facts: {
        formId: notice.formId,
        clientId: notice.clientId,
        clientName: notice.clientName,
        pain: notice.pain,
      },
      onceKey: checkInFormSentOnceKey(notice.formId),
      arrivedAt: notice.sentAt.toISOString(),
    });
  }
}
