import type { FormReminderBellPort } from "~/bounded-contexts/programs/check-in-forms/domain/form-reminder";
import type { ClientBellFacade } from "~/bounded-contexts/clients/public/client-bell-facade";
import {
  CHECK_IN_FORM_BELL_KINDS,
  checkInFormReminderOnceKey,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-bell";

export class ClientsFormReminderBellAdapter implements FormReminderBellPort {
  constructor(private readonly clientBellFacade: ClientBellFacade) {}

  async formStillDue(
    item: Parameters<FormReminderBellPort["formStillDue"]>[0],
  ): Promise<void> {
    await this.clientBellFacade.record({
      clientId: item.clientId,
      kind: CHECK_IN_FORM_BELL_KINDS.reminder,
      facts: {},
      onceKey: checkInFormReminderOnceKey(item),
      arrivedAt: item.at.toISOString(),
    });
  }
}
