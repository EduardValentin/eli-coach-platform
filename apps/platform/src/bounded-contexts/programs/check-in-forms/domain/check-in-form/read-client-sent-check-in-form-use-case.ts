import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { CheckInFormsPort } from "./check-in-forms-port";
import {
  type SentCheckInFormReading,
  sentFormReadingOf,
} from "./sent-check-in-form-reading";

type ReadClientSentCheckInFormUseCaseOptions = {
  checkInFormsPort: Pick<CheckInFormsPort, "findById">;
  checkInFormAttachmentsPort: Pick<CheckInFormAttachmentsPort, "listOfForm">;
};

export class ReadClientSentCheckInFormUseCase {
  constructor(
    private readonly options: ReadClientSentCheckInFormUseCaseOptions,
  ) {}

  async execute(query: {
    clientId: string;
    formId: string;
  }): Promise<SentCheckInFormReading> {
    const form = await this.options.checkInFormsPort.findById(query.formId);
    if (form === null || !form.isOwnedBy(query.clientId)) {
      return { status: "not-found" };
    }

    return sentFormReadingOf(
      form,
      await this.options.checkInFormAttachmentsPort.listOfForm(query.formId),
    );
  }
}
