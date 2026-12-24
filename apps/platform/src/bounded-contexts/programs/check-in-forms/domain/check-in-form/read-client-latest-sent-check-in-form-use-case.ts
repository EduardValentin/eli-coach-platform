import type { CheckInFormAttachmentsPort } from "./check-in-form-attachments-port";
import type { CheckInFormsPort } from "./check-in-forms-port";
import type { ClientTimeZonePort } from "./client-time-zone-port";
import {
  type FoundSentCheckInFormReading,
  sentFormReadingOf,
} from "./sent-check-in-form-reading";

type ClientLatestSentCheckInFormReading =
  | { status: "unknown-client" }
  | { status: "none-sent" }
  | ({ formId: string } & FoundSentCheckInFormReading);

type ReadClientLatestSentCheckInFormUseCaseOptions = {
  clientTimeZonePort: ClientTimeZonePort;
  checkInFormsPort: Pick<CheckInFormsPort, "findById" | "listSentForCoach">;
  checkInFormAttachmentsPort: Pick<CheckInFormAttachmentsPort, "listOfForm">;
};

export class ReadClientLatestSentCheckInFormUseCase {
  constructor(
    private readonly options: ReadClientLatestSentCheckInFormUseCaseOptions,
  ) {}

  async execute(query: {
    clientId: string;
  }): Promise<ClientLatestSentCheckInFormReading> {
    const timeZone = await this.options.clientTimeZonePort.timeZoneOf(
      query.clientId,
    );
    if (timeZone === null) {
      return { status: "unknown-client" };
    }

    const [latest] = await this.options.checkInFormsPort.listSentForCoach(
      query.clientId,
    );
    if (latest === undefined) {
      return { status: "none-sent" };
    }

    const [form, attachments] = await Promise.all([
      this.options.checkInFormsPort.findById(latest.id),
      this.options.checkInFormAttachmentsPort.listOfForm(latest.id),
    ]);
    if (form === null) {
      return { status: "none-sent" };
    }

    return { formId: latest.id, ...sentFormReadingOf(form, attachments) };
  }
}
