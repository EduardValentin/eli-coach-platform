import type { FormDueBellPort } from "~/bounded-contexts/programs/check-in-forms/domain/form-due-notice";
import type { ClientBellFacade } from "~/bounded-contexts/clients/public/client-bell-facade";
import {
  CHECK_IN_FORM_BELL_KINDS,
  checkInFormDueOnceKey,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-bell";

export class ClientsFormDueBellAdapter implements FormDueBellPort {
  constructor(private readonly clientBellFacade: ClientBellFacade) {}

  async formDue(
    item: Parameters<FormDueBellPort["formDue"]>[0],
  ): Promise<void> {
    await this.clientBellFacade.record({
      clientId: item.clientId,
      kind: CHECK_IN_FORM_BELL_KINDS.due,
      facts: {},
      onceKey: checkInFormDueOnceKey(item),
      arrivedAt: item.at.toISOString(),
    });
  }
}
