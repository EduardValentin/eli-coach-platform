import type { CheckInFormAnswersSnapshot } from "./check-in-form-answers";
import type { AddedAttachment } from "./check-in-form-attachment";
import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { CheckInFormsPort } from "./check-in-forms-port";
import type { FormIncidentsPort } from "./form-incidents-port";
import type { OwnClientPort } from "./own-client-port";

export type OwnSentCheckInFormReading =
  | { status: "not-found" }
  | {
      status: "form";
      sentAt: Date;
      answers: CheckInFormAnswersSnapshot;
      attachments: AddedAttachment[];
    };

type ReadOwnSentCheckInFormUseCaseOptions = {
  ownClientPort: OwnClientPort;
  checkInFormsPort: Pick<CheckInFormsPort, "findById">;
  checkInFormAttachmentsPort: Pick<CheckInFormAttachmentsPort, "listOfForm">;
  formIncidentsPort: FormIncidentsPort;
};

export class ReadOwnSentCheckInFormUseCase {
  constructor(private readonly options: ReadOwnSentCheckInFormUseCaseOptions) {}

  async execute(query: {
    formId: string;
    authSubjectId: string;
  }): Promise<OwnSentCheckInFormReading> {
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

    const attachments =
      await this.options.checkInFormAttachmentsPort.listOfForm(query.formId);
    const { sentAt, answers } = form.toSnapshot();

    return {
      status: "form",
      sentAt,
      answers,
      attachments: attachments.map((attachment) => attachment.asAdded()),
    };
  }
}
