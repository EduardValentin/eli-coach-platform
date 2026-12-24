import type { ClockPort } from "../clock-port";

import type { CheckInFormsPort } from "./check-in-forms-port";
import type { FormIncidentsPort } from "./form-incidents-port";

type RecordCheckInFormOpeningResult =
  { status: "recorded" } | { status: "not-found" } | { status: "not-recorded" };

type RecordCheckInFormOpeningUseCaseOptions = {
  checkInFormsPort: Pick<CheckInFormsPort, "findById" | "recordCoachOpening">;
  formIncidentsPort: Pick<FormIncidentsPort, "formOpeningNotRecorded">;
  clockPort: ClockPort;
};

export class RecordCheckInFormOpeningUseCase {
  constructor(
    private readonly options: RecordCheckInFormOpeningUseCaseOptions,
  ) {}

  async execute(opening: {
    clientId: string;
    formId: string;
  }): Promise<RecordCheckInFormOpeningResult> {
    const form = await this.options.checkInFormsPort.findById(opening.formId);
    if (form === null || !form.isOwnedBy(opening.clientId)) {
      return { status: "not-found" };
    }

    try {
      await this.options.checkInFormsPort.recordCoachOpening({
        formId: opening.formId,
        at: this.options.clockPort.now(),
      });

      return { status: "recorded" };
    } catch (error) {
      this.options.formIncidentsPort.formOpeningNotRecorded({
        formId: opening.formId,
        error,
      });

      return { status: "not-recorded" };
    }
  }
}
