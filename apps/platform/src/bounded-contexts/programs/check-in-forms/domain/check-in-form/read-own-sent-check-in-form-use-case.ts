import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { CheckInFormsPort } from "./check-in-forms-port";
import type { FormIncidentsPort } from "./form-incidents-port";
import type { OwnClientPort } from "./own-client-port";
import {
  type SentCheckInFormReading,
  sentFormReadingOf,
} from "./sent-check-in-form-reading";

type ReadOwnSentCheckInFormUseCaseOptions = {
  ownClientPort: OwnClientPort;
  checkInFormsPort: Pick<CheckInFormsPort, "findById">;
  checkInFormAttachmentsPort: Pick<CheckInFormAttachmentsPort, "listOfForm">;
  formIncidentsPort: Pick<FormIncidentsPort, "formAccessRefused">;
};

export class ReadOwnSentCheckInFormUseCase {
  constructor(private readonly options: ReadOwnSentCheckInFormUseCaseOptions) {}

  async execute(query: {
    formId: string;
    authSubjectId: string;
  }): Promise<SentCheckInFormReading> {
    const [clientId, form] = await Promise.all([
      this.options.ownClientPort.clientIdOf(query.authSubjectId),
      this.options.checkInFormsPort.findById(query.formId),
    ]);
    if (form === null) {
      return { status: "not-found" };
    }
    if (clientId === null || !form.isOwnedBy(clientId)) {
      this.options.formIncidentsPort.formAccessRefused({
        requesterRole: "CLIENT",
        formId: query.formId,
      });

      return { status: "not-found" };
    }

    return sentFormReadingOf(
      form,
      await this.options.checkInFormAttachmentsPort.listOfForm(query.formId),
    );
  }
}
