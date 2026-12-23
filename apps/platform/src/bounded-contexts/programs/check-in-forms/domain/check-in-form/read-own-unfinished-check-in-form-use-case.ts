import type { CheckInFormDraft } from "./check-in-form-answers";
import type { AddedAttachment } from "./check-in-form-attachment";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { CheckInFormIdsPort } from "./check-in-form-ids-port";
import type { UnfinishedCheckInFormsPort } from "./unfinished-check-in-forms-port";

export type OwnUnfinishedCheckInFormReading = {
  sendId: string;
  unfinished: { answers: CheckInFormDraft; files: AddedAttachment[] } | null;
};

type ReadOwnUnfinishedCheckInFormUseCaseOptions = {
  checkInFormIdsPort: Pick<CheckInFormIdsPort, "sendIdAfter">;
  unfinishedCheckInFormsPort: Pick<UnfinishedCheckInFormsPort, "findOf">;
  checkInFormAttachmentsPort: Pick<CheckInFormAttachmentsPort, "listUnsentOf">;
};

export class ReadOwnUnfinishedCheckInFormUseCase {
  constructor(
    private readonly options: ReadOwnUnfinishedCheckInFormUseCaseOptions,
  ) {}

  async execute(query: {
    clientId: string;
    sentForms: number;
    now: Date;
  }): Promise<OwnUnfinishedCheckInFormReading> {
    const sendId = this.options.checkInFormIdsPort.sendIdAfter({
      clientId: query.clientId,
      sentForms: query.sentForms,
    });
    const form = await this.options.unfinishedCheckInFormsPort.findOf(
      query.clientId,
    );

    if (form === null || !form.isUnder(sendId) || form.isGoneAt(query.now)) {
      return { sendId, unfinished: null };
    }

    const unsent = await this.options.checkInFormAttachmentsPort.listUnsentOf(
      query.clientId,
    );

    return {
      sendId,
      unfinished: {
        answers: form.toSnapshot().answers,
        files: unsent
          .filter(
            (file) => file.wasAddedUnder(sendId) && !file.isGoneAt(query.now),
          )
          .map((file) => file.asAdded()),
      },
    };
  }
}
